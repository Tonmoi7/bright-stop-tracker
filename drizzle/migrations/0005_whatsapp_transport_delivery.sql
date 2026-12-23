
CREATE TABLE public.whatsapp_preferences (
  user_id uuid PRIMARY KEY,
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  enabled boolean NOT NULL DEFAULT false,
  consent_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.whatsapp_preferences TO authenticated;
GRANT ALL ON public.whatsapp_preferences TO service_role;

ALTER TABLE public.whatsapp_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "preferences own"
ON public.whatsapp_preferences
FOR ALL TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());


CREATE TABLE public.whatsapp_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  template_name text NOT NULL DEFAULT 'school_transport_update',
  template_status text NOT NULL DEFAULT 'PENDING',
  enabled boolean NOT NULL DEFAULT false,
  account_state text NOT NULL DEFAULT 'connected'
);

GRANT SELECT ON public.whatsapp_config TO authenticated;
GRANT ALL ON public.whatsapp_config TO service_role;

ALTER TABLE public.whatsapp_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "config read"
ON public.whatsapp_config
FOR SELECT TO authenticated
USING (true);

INSERT INTO public.whatsapp_config(id) VALUES (true);


CREATE TABLE public.whatsapp_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  school_id uuid REFERENCES public.schools(id),
  recipient text NOT NULL,
  alert_label text NOT NULL,
  state text NOT NULL DEFAULT 'pending',
  provider_id text UNIQUE,
  error jsonb,
  status_times jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  attempted_at timestamptz
);

CREATE INDEX whatsapp_outbox_work
ON public.whatsapp_outbox(state, created_at);

CREATE INDEX whatsapp_outbox_user
ON public.whatsapp_outbox(user_id);

CREATE INDEX whatsapp_outbox_school
ON public.whatsapp_outbox(school_id);

GRANT SELECT ON public.whatsapp_outbox TO authenticated;
GRANT ALL ON public.whatsapp_outbox TO service_role;

ALTER TABLE public.whatsapp_outbox ENABLE ROW LEVEL SECURITY;

CREATE POLICY "outbox authorized"
ON public.whatsapp_outbox
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_school_admin(auth.uid(), school_id)
  OR public.has_role(auth.uid(), 'super_admin')
);


CREATE TABLE public.whatsapp_webhook_events (
  delivery_id text PRIMARY KEY,
  event text NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_error text,
  last_attempt_at timestamptz
);

CREATE INDEX whatsapp_events_pending
ON public.whatsapp_webhook_events(last_attempt_at)
WHERE processed_at IS NULL;

GRANT SELECT ON public.whatsapp_webhook_events TO authenticated;
GRANT ALL ON public.whatsapp_webhook_events TO service_role;

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "inbox platform"
ON public.whatsapp_webhook_events
FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'));


CREATE TABLE public.whatsapp_status_events (
  delivery_id text REFERENCES public.whatsapp_webhook_events(delivery_id),
  ordinal integer,
  provider_id text NOT NULL,
  state text NOT NULL,
  occurred_at timestamptz,
  errors jsonb,
  PRIMARY KEY (delivery_id, ordinal)
);

CREATE INDEX whatsapp_status_provider
ON public.whatsapp_status_events(provider_id);

GRANT ALL ON public.whatsapp_status_events TO service_role;

ALTER TABLE public.whatsapp_status_events ENABLE ROW LEVEL SECURITY;


CREATE FUNCTION public.queue_whatsapp_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  pref public.whatsapp_preferences;
  sid uuid;
  label text;
BEGIN
  SELECT *
  INTO pref
  FROM public.whatsapp_preferences
  WHERE user_id = NEW.user_id
    AND enabled;

  IF pref.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT school_id
  INTO sid
  FROM public.students
  WHERE id = NEW.student_id;

  IF sid IS NULL THEN
    SELECT b.school_id
    INTO sid
    FROM public.trips t
    JOIN public.buses b ON b.id = t.bus_id
    WHERE t.id = NEW.trip_id;
  END IF;

  IF sid IS NULL
     OR EXISTS (
       SELECT 1
       FROM public.schools
       WHERE id = sid
         AND is_demo
     )
  THEN
    RETURN NEW;
  END IF;

  label := CASE split_part(NEW.kind, ':', 1)
    WHEN 'trip_started' THEN 'Bus journey started'
    WHEN 'return_started' THEN 'Return journey started'
    WHEN 'delay' THEN 'Bus delayed'
    WHEN 'approaching_pickup' THEN 'Bus approaching pickup'
    WHEN 'approaching_drop' THEN 'Bus approaching drop-off'
    WHEN 'boarded' THEN 'Student boarded the bus'
    WHEN 'dropped' THEN 'Student dropped off'
    WHEN 'absent' THEN 'Student did not board'
    WHEN 'reached_school' THEN 'Bus reached school'
    WHEN 'emergency' THEN 'Emergency reported; contact school now'
    ELSE NULL
  END;

  IF label IS NOT NULL THEN
    INSERT INTO public.whatsapp_outbox (
      notification_id,
      user_id,
      school_id,
      recipient,
      alert_label
    )
    VALUES (
      NEW.id,
      NEW.user_id,
      sid,
      replace(pref.phone, '+', ''),
      label
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_whatsapp_notification()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER queue_whatsapp
AFTER INSERT ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.queue_whatsapp_notification();


CREATE FUNCTION public.reconcile_whatsapp(_provider_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  best text;
  times jsonb;
  errs jsonb;
BEGIN
  SELECT state
  INTO best
  FROM public.whatsapp_status_events
  WHERE provider_id = _provider_id
  ORDER BY
    CASE state
      WHEN 'read' THEN 5
      WHEN 'delivered' THEN 4
      WHEN 'failed' THEN 3
      WHEN 'sent' THEN 2
      ELSE 1
    END DESC,
    occurred_at DESC NULLS LAST
  LIMIT 1;

  SELECT COALESCE(jsonb_object_agg(state, at), '{}')
  INTO times
  FROM (
    SELECT state, min(occurred_at) at
    FROM public.whatsapp_status_events
    WHERE provider_id = _provider_id
      AND occurred_at IS NOT NULL
    GROUP BY state
  ) x;

  SELECT jsonb_agg(errors)
  INTO errs
  FROM public.whatsapp_status_events
  WHERE provider_id = _provider_id
    AND errors IS NOT NULL
    AND errors <> '[]'::jsonb;

  UPDATE public.whatsapp_outbox
  SET
    state = COALESCE(best, state),
    status_times = times,
    error = COALESCE(errs, error)
  WHERE provider_id = _provider_id;
END;
$$;


CREATE FUNCTION public.process_whatsapp_event(_delivery text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  e public.whatsapp_webhook_events;
  v jsonb;
  s jsonb;
  i integer := 0;
  ev text;
BEGIN
  SELECT *
  INTO e
  FROM public.whatsapp_webhook_events
  WHERE delivery_id = _delivery
  FOR UPDATE;

  IF NOT FOUND OR e.processed_at IS NOT NULL THEN
    RETURN;
  END IF;

  v := e.payload #> '{entry,0,changes,0,value}';

  IF e.event = 'whatsapp.status' THEN

    FOR s IN
      SELECT value
      FROM jsonb_array_elements(
        CASE
          WHEN jsonb_typeof(v->'statuses') = 'array'
          THEN v->'statuses'
          ELSE '[]'::jsonb
        END
      )
    LOOP
      i := i + 1;

      IF COALESCE(s->>'id', '') <> ''
         AND s->>'status' IN ('sent', 'delivered', 'read', 'failed')
      THEN
        INSERT INTO public.whatsapp_status_events
        VALUES (
          e.delivery_id,
          i,
          s->>'id',
          s->>'status',
          CASE
            WHEN (s->>'timestamp') ~ '^[0-9]{1,11}$'
            THEN to_timestamp((s->>'timestamp')::bigint)
            ELSE NULL
          END,
          s->'errors'
        )
        ON CONFLICT DO NOTHING;

        PERFORM public.reconcile_whatsapp(s->>'id');
      END IF;
    END LOOP;

  ELSIF e.event = 'whatsapp.template_status' THEN

    UPDATE public.whatsapp_config
    SET
      template_status = COALESCE(v->>'event', template_status),
      enabled = CASE
        WHEN v->>'event' = 'APPROVED' THEN enabled
        ELSE false
      END
    WHERE template_name = v->>'message_template_name';

  ELSIF e.event = 'whatsapp.account_update' THEN

    ev := v->>'event';

    IF ev IN (
      'PARTNER_REMOVED',
      'PARTNER_APP_UNINSTALLED',
      'ACCOUNT_OFFBOARDED',
      'ACCOUNT_DELETED'
    )
    OR (
      ev = 'DISABLED_UPDATE'
      AND v #>> '{ban_info,waba_ban_state}' = 'DISABLE'
    )
    THEN
      UPDATE public.whatsapp_config
      SET
        enabled = false,
        account_state = ev;

    ELSIF ev = 'ACCOUNT_RECONNECTED' THEN

      UPDATE public.whatsapp_config
      SET account_state = 'connected';

    END IF;
  END IF;

  UPDATE public.whatsapp_webhook_events
  SET
    processed_at = now(),
    processing_error = NULL,
    last_attempt_at = now()
  WHERE delivery_id = _delivery;
END;
$$;


CREATE FUNCTION public.claim_whatsapp(
  _school_id uuid DEFAULT NULL,
  _user_id uuid DEFAULT NULL
)
RETURNS SETOF public.whatsapp_outbox
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.whatsapp_outbox
  SET
    state = 'unresolved',
    error = '{"message":"Sending interrupted; review before resending"}'
  WHERE state = 'sending'
    AND attempted_at < now() - interval '2 minutes';

  UPDATE public.whatsapp_outbox
  SET state = 'expired'
  WHERE state = 'pending'
    AND created_at < now() - interval '15 minutes';

  UPDATE public.whatsapp_outbox o
  SET state = 'cancelled'
  WHERE state = 'pending'
    AND NOT EXISTS (
      SELECT 1
      FROM public.whatsapp_preferences p
      WHERE p.user_id = o.user_id
        AND p.enabled
        AND replace(p.phone, '+', '') = o.recipient
    );

  IF NOT EXISTS (
    SELECT 1
    FROM public.whatsapp_config
    WHERE enabled
      AND template_status = 'APPROVED'
      AND account_state = 'connected'
  )
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.whatsapp_outbox
  SET
    state = 'sending',
    attempted_at = now()
  WHERE id IN (
    SELECT id
    FROM public.whatsapp_outbox
    WHERE state = 'pending'
      AND (_school_id IS NULL OR school_id = _school_id)
      AND (_user_id IS NULL OR user_id = _user_id)
    ORDER BY created_at
    LIMIT 5
    FOR UPDATE SKIP LOCKED
  )
  RETURNING *;
END;
$$;


REVOKE ALL ON FUNCTION
  public.reconcile_whatsapp(text),
  public.process_whatsapp_event(text),
  public.claim_whatsapp(uuid, uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.reconcile_whatsapp(text),
  public.process_whatsapp_event(text),
  public.claim_whatsapp(uuid, uuid)
TO service_role;
