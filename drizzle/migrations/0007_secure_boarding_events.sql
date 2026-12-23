
-- 0007: Secure boarding events and support idempotent offline retries.

-- 1. Add a unique identifier to every boarding request.
ALTER TABLE public.boarding_events
  ADD COLUMN request_id uuid;

-- Preserve existing records.
UPDATE public.boarding_events
SET request_id = gen_random_uuid()
WHERE request_id IS NULL;

ALTER TABLE public.boarding_events
  ALTER COLUMN request_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN request_id SET NOT NULL;

CREATE UNIQUE INDEX boarding_events_request_id_uidx
  ON public.boarding_events(request_id);


-- 2. Remove the old RPC signature.
DROP FUNCTION IF EXISTS public.record_boarding(
  text,
  uuid,
  public.boarding_event_type,
  text,
  timestamptz
);


-- 3. Secure boarding RPC with offline retry protection.
CREATE OR REPLACE FUNCTION public.record_boarding(
  _request_id uuid,
  _qr_token text,
  _student_id uuid,
  _event public.boarding_event_type,
  _method text DEFAULT 'manual',
  _occurred_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.students;
  t public.trips;
  sch_name text;
  event_time timestamptz;
  inserted_id uuid;

  existing_actor uuid;
  existing_student uuid;
  existing_event public.boarding_event_type;
  existing_method text;
  existing_occurred_at timestamptz;
  existing_name text;
BEGIN

  -- 4. Require authentication.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- 5. Validate request ID.
  IF _request_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Missing request ID'
    );
  END IF;

  -- 6. Exactly one student identifier must be provided.
  IF (_qr_token IS NULL) = (_student_id IS NULL) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Provide either a QR token or a student ID'
    );
  END IF;

  -- 7. Validate event type.
  IF _event IS NULL
     OR _event NOT IN ('boarded', 'dropped', 'absent') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Invalid boarding event'
    );
  END IF;

  -- 8. Validate boarding method.
  IF _method IS NULL
     OR _method NOT IN ('qr', 'manual') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Invalid boarding method'
    );
  END IF;

  -- QR method must use a QR token.
  -- Manual method must use a student ID.
  IF (_method = 'qr' AND _qr_token IS NULL)
     OR (_method = 'manual' AND _student_id IS NULL) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Boarding method does not match student identification method'
    );
  END IF;

  -- 9. Validate original event timestamp.
  event_time := COALESCE(_occurred_at, now());

  IF event_time < now() - interval '24 hours' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'This offline event is older than 24 hours'
    );
  END IF;

  IF event_time > now() + interval '5 minutes' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Event timestamp is too far in the future'
    );
  END IF;

  -- 10. Find the student.
  IF _qr_token IS NOT NULL THEN
    SELECT *
    INTO s
    FROM public.students
    WHERE qr_token = _qr_token;
  ELSE
    SELECT *
    INTO s
    FROM public.students
    WHERE id = _student_id;
  END IF;

  IF s.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Student not found'
    );
  END IF;

  -- 11. Verify current driver assignment BEFORE checking
  -- an existing request. This prevents old request IDs from
  -- revealing student information to an unassigned driver.
  IF s.bus_id IS NULL
     OR NOT public.is_bus_driver(auth.uid(), s.bus_id) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Student is not assigned to your bus'
    );
  END IF;

  -- 12. Check whether this request was already processed.
  SELECT
    be.recorded_by,
    be.student_id,
    be.event,
    be.method,
    be.occurred_at,
    st.full_name
  INTO
    existing_actor,
    existing_student,
    existing_event,
    existing_method,
    existing_occurred_at,
    existing_name
  FROM public.boarding_events AS be
  LEFT JOIN public.students AS st
    ON st.id = be.student_id
  WHERE be.request_id = _request_id;

  IF FOUND THEN

    IF existing_actor IS DISTINCT FROM auth.uid() THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Invalid request ID'
      );
    END IF;

    -- A request ID cannot represent a different event.
    IF existing_student IS DISTINCT FROM s.id
       OR existing_event IS DISTINCT FROM _event
       OR existing_method IS DISTINCT FROM _method
       OR existing_occurred_at IS DISTINCT FROM event_time THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Request ID was already used for a different event'
      );
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'student', COALESCE(existing_name, s.full_name),
      'event', existing_event,
      'duplicate', true
    );
  END IF;

  -- 13. Find and lock the active trip.
  -- The row lock protects the trip while this transaction
  -- records the boarding event.
  SELECT *
  INTO t
  FROM public.trips
  WHERE bus_id = s.bus_id
    AND ended_at IS NULL
  ORDER BY started_at DESC
  LIMIT 1
  FOR UPDATE;

  IF t.id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Start a trip first'
    );
  END IF;

  -- 14. Insert once. Unique request_id protects concurrent retries.
  INSERT INTO public.boarding_events (
    request_id,
    trip_id,
    student_id,
    bus_id,
    event,
    method,
    recorded_by,
    occurred_at
  )
  VALUES (
    _request_id,
    t.id,
    s.id,
    s.bus_id,
    _event,
    _method,
    auth.uid(),
    event_time
  )
  ON CONFLICT (request_id) DO NOTHING
  RETURNING id INTO inserted_id;

  -- 15. Handle a concurrent duplicate request.
  IF inserted_id IS NULL THEN

    SELECT
      be.recorded_by,
      be.student_id,
      be.event,
      be.method,
      be.occurred_at,
      st.full_name
    INTO
      existing_actor,
      existing_student,
      existing_event,
      existing_method,
      existing_occurred_at,
      existing_name
    FROM public.boarding_events AS be
    LEFT JOIN public.students AS st
      ON st.id = be.student_id
    WHERE be.request_id = _request_id;

    IF NOT FOUND THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Could not confirm the boarding request. Please retry.'
      );
    END IF;

    IF existing_actor IS DISTINCT FROM auth.uid() THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Invalid request ID'
      );
    END IF;

    IF existing_student IS DISTINCT FROM s.id
       OR existing_event IS DISTINCT FROM _event
       OR existing_method IS DISTINCT FROM _method
       OR existing_occurred_at IS DISTINCT FROM event_time THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Request ID was already used for a different event'
      );
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'student', COALESCE(existing_name, s.full_name),
      'event', existing_event,
      'duplicate', true
    );
  END IF;

  -- 16. Get school name for notification messages.
  SELECT name
  INTO sch_name
  FROM public.schools
  WHERE id = s.school_id;

  -- 17. Notify parents and update trip status.
  IF _event = 'boarded' THEN

    PERFORM public.notify_student_parents(
      s.id,
      t.id,
      'boarded',
      s.full_name || ' boarded the bus',
      'Verified by ' || _method || ' at ' ||
      to_char(
        event_time AT TIME ZONE 'Asia/Kolkata',
        'HH12:MI AM'
      ) || '.'
    );

    IF t.direction = 'to_school' THEN
      UPDATE public.trips
      SET status = 'student_picked_up'
      WHERE id = t.id
        AND status IN ('on_route', 'approaching_pickup');
    END IF;

  ELSIF _event = 'dropped' THEN

    PERFORM public.notify_student_parents(
      s.id,
      t.id,
      'dropped',
      CASE
        WHEN t.direction = 'to_school'
          THEN s.full_name || ' was dropped at school'
        ELSE s.full_name || ' left the bus'
      END,
      'Recorded at ' ||
      to_char(
        event_time AT TIME ZONE 'Asia/Kolkata',
        'HH12:MI AM'
      ) || '.'
    );

  ELSE

    PERFORM public.notify_student_parents(
      s.id,
      t.id,
      'absent',
      s.full_name || ' did not board',
      'The driver marked ' || s.full_name ||
      ' as not boarding today. Contact ' ||
      COALESCE(sch_name, 'the school') ||
      ' if unexpected.',
      'warning'
    );

  END IF;

  -- 18. Record successful action in audit log.
  INSERT INTO public.audit_logs (
    actor_id,
    school_id,
    action,
    entity,
    entity_id,
    details
  )
  VALUES (
    auth.uid(),
    s.school_id,
    'boarding.' || _event,
    'student',
    s.id::text,
    jsonb_build_object(
      'method', _method,
      'trip', t.id,
      'request_id', _request_id
    )
  );

  -- 19. Return successful response.
  RETURN jsonb_build_object(
    'ok', true,
    'student', s.full_name,
    'event', _event,
    'duplicate', false
  );

END;
$$;


-- 20. Restrict direct table modifications.
-- Boarding records must be created through the secure RPC.
REVOKE INSERT, UPDATE, DELETE
ON public.boarding_events
FROM PUBLIC, anon, authenticated;


-- 21. Restrict RPC execution.
REVOKE EXECUTE ON FUNCTION public.record_boarding(
  uuid,
  text,
  uuid,
  public.boarding_event_type,
  text,
  timestamptz
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_boarding(
  uuid,
  text,
  uuid,
  public.boarding_event_type,
  text,
  timestamptz
) TO authenticated;
