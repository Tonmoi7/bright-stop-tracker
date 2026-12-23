CREATE TYPE public.app_role AS ENUM ('super_admin','school_admin','driver','parent');
CREATE TYPE public.trip_status AS ENUM ('not_started','on_route','approaching_pickup','student_picked_up','approaching_school','reached_school','returning_home','completed');
CREATE TYPE public.boarding_event_type AS ENUM ('boarded','dropped','absent');

-- SCHOOLS
CREATE TABLE public.schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  phone text,
  email text,
  lat double precision NOT NULL DEFAULT 22.58,
  lng double precision NOT NULL DEFAULT 88.414,
  geofence_m integer NOT NULL DEFAULT 150,
  brand_color text DEFAULT '#1d4ed8',
  plan text NOT NULL DEFAULT 'trial',
  billing_cycle text NOT NULL DEFAULT 'monthly',
  status text NOT NULL DEFAULT 'active',
  trial_ends_at timestamptz DEFAULT (now() + interval '30 days'),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.schools TO authenticated;
GRANT ALL ON public.schools TO service_role;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  avatar_url text,
  licence_number text,
  licence_expiry date,
  location_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ROLES
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  school_id uuid REFERENCES public.schools(id) ON DELETE CASCADE,
  UNIQUE (user_id, role, school_id)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(
  _user_id uuid,
  _role public.app_role
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND EXISTS (
      SELECT 1
      FROM public.user_roles
      WHERE user_id = _user_id
        AND role = _role
    );
$$;
CREATE OR REPLACE FUNCTION public.is_school_admin(
  _user_id uuid,
  _school_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND (
      public.has_role(_user_id, 'super_admin')
      OR EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND role = 'school_admin'
          AND school_id = _school_id
      )
    );
$$;
CREATE OR REPLACE FUNCTION public.is_school_member(
  _user_id uuid,
  _school_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND (
      public.has_role(_user_id, 'super_admin')
      OR EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
          AND school_id = _school_id
      )
    );
$$;

-- ROUTES & STOPS
CREATE TABLE public.routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL,
  distance_km numeric(6,2) DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  name text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  seq integer NOT NULL DEFAULT 1,
  morning_time time,
  afternoon_time time,
  geofence_m integer NOT NULL DEFAULT 400
);

-- BUSES
CREATE TABLE public.buses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  bus_number text NOT NULL,
  registration_number text NOT NULL,
  capacity integer NOT NULL DEFAULT 40,
  model text,
  attendant_name text,
  attendant_phone text,
  driver_id uuid,
  route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  speed_limit_kmh integer NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.maintenance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id uuid NOT NULL REFERENCES public.buses(id) ON DELETE CASCADE,
  description text NOT NULL,
  service_date date NOT NULL DEFAULT current_date,
  next_due date,
  cost numeric(10,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- STUDENTS
CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_code text NOT NULL,
  full_name text NOT NULL,
  class_name text,
  section text,
  photo_path text,
  bus_id uuid REFERENCES public.buses(id) ON DELETE SET NULL,
  pickup_stop_id uuid REFERENCES public.stops(id) ON DELETE SET NULL,
  drop_stop_id uuid REFERENCES public.stops(id) ON DELETE SET NULL,
  qr_token text NOT NULL DEFAULT encode(gen_random_bytes(12),'hex') UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, student_code)
);
CREATE TABLE public.student_guardians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  parent_id uuid NOT NULL,
  relation text DEFAULT 'Parent',
  UNIQUE (student_id, parent_id)
);

-- TRIPS / LOCATIONS / BOARDING
CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id uuid NOT NULL REFERENCES public.buses(id) ON DELETE CASCADE,
  route_id uuid REFERENCES public.routes(id) ON DELETE SET NULL,
  driver_id uuid NOT NULL,
  direction text NOT NULL DEFAULT 'to_school',
  status public.trip_status NOT NULL DEFAULT 'on_route',
  next_stop_seq integer NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  last_lat double precision,
  last_lng double precision,
  last_speed double precision,
  last_heading double precision,
  last_update_at timestamptz,
  delay_reason text
);
CREATE UNIQUE INDEX one_active_trip_per_bus ON public.trips(bus_id) WHERE ended_at IS NULL;

CREATE TABLE public.bus_locations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  bus_id uuid NOT NULL REFERENCES public.buses(id) ON DELETE CASCADE,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  speed double precision DEFAULT 0,
  heading double precision DEFAULT 0,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.bus_locations(trip_id, recorded_at DESC);

CREATE TABLE public.boarding_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  bus_id uuid REFERENCES public.buses(id) ON DELETE SET NULL,
  event public.boarding_event_type NOT NULL,
  method text NOT NULL DEFAULT 'manual',
  recorded_by uuid,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  severity text NOT NULL DEFAULT 'info',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.notifications(user_id, created_at DESC);

CREATE TABLE public.alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  bus_id uuid REFERENCES public.buses(id) ON DELETE CASCADE,
  trip_id uuid REFERENCES public.trips(id) ON DELETE SET NULL,
  kind text NOT NULL,
  message text,
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'support',
  subject text NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  school_id uuid,
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Authenticated application access. Row-level security controls which rows are visible.
GRANT SELECT, INSERT, UPDATE, DELETE
ON public.routes, public.stops, public.buses, public.maintenance_records,
   public.students, public.student_guardians, public.alerts,
   public.announcements, public.support_requests, public.notifications
TO authenticated;

-- Trip access: direct driver updates are limited to delay_reason.
GRANT SELECT, INSERT ON public.trips TO authenticated;
REVOKE UPDATE, DELETE ON public.trips FROM authenticated;
GRANT UPDATE (delay_reason) ON public.trips TO authenticated;

-- Location and boarding event access.
GRANT SELECT, INSERT ON public.bus_locations, public.boarding_events TO authenticated;

-- Audit logs are read-only to authenticated users.
GRANT SELECT ON public.audit_logs TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;

-- Trusted backend operations.
GRANT ALL ON public.routes, public.stops, public.buses, public.maintenance_records,
   public.students, public.student_guardians, public.trips, public.bus_locations,
   public.boarding_events, public.notifications, public.alerts, public.announcements,
   public.support_requests, public.audit_logs, public.schools, public.profiles,
   public.user_roles
TO service_role;

ALTER TABLE public.routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boarding_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- access helpers
CREATE OR REPLACE FUNCTION public.is_guardian(
  _user_id uuid,
  _student_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND EXISTS (
      SELECT 1
      FROM public.student_guardians
      WHERE parent_id = _user_id
        AND student_id = _student_id
    );
$$;
CREATE OR REPLACE FUNCTION public.parent_can_see_bus(
  _user_id uuid,
  _bus_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND EXISTS (
      SELECT 1
      FROM public.student_guardians AS g
      JOIN public.students AS s
        ON s.id = g.student_id
      WHERE g.parent_id = _user_id
        AND s.bus_id = _bus_id
    );
$$;
CREATE OR REPLACE FUNCTION public.is_bus_driver(
  _user_id uuid,
  _bus_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND EXISTS (
      SELECT 1
      FROM public.buses
      WHERE id = _bus_id
        AND driver_id = _user_id
    );
$$;
CREATE OR REPLACE FUNCTION public.bus_school(_bus_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.buses WHERE id=_bus_id
$$;
CREATE OR REPLACE FUNCTION public.route_school(_route_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.routes WHERE id=_route_id
$$;
CREATE OR REPLACE FUNCTION public.student_school(_student_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT school_id FROM public.students WHERE id=_student_id
$$;
CREATE OR REPLACE FUNCTION public.can_see_route(
  _user_id uuid,
  _route_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (
      _user_id = auth.uid()
      OR auth.role() = 'service_role'
    )
    AND (
      public.is_school_member(
        _user_id,
        public.route_school(_route_id)
      )
      OR EXISTS (
        SELECT 1
        FROM public.buses AS b
        WHERE b.route_id = _route_id
          AND (
            b.driver_id = _user_id
            OR public.parent_can_see_bus(_user_id, b.id)
          )
      )
    );
$$;


-- Restrict authorization helper execution.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_school_admin(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_school_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_guardian(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.parent_can_see_bus(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_bus_driver(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_see_route(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bus_school(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.route_school(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.student_school(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_school_admin(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_school_member(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_guardian(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.parent_can_see_bus(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_bus_driver(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_see_route(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bus_school(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.route_school(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.student_school(uuid) TO authenticated, service_role;

-- POLICIES
CREATE POLICY "schools read" ON public.schools FOR SELECT TO authenticated USING (
  public.is_school_member(auth.uid(), id)
  OR EXISTS (SELECT 1 FROM public.student_guardians g JOIN public.students s ON s.id=g.student_id WHERE g.parent_id=auth.uid() AND s.school_id=schools.id));
CREATE POLICY "schools super write" ON public.schools FOR ALL TO authenticated USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "schools admin update" ON public.schools FOR UPDATE TO authenticated USING (public.is_school_admin(auth.uid(), id)) WITH CHECK (public.is_school_admin(auth.uid(), id));

CREATE POLICY "profiles own" ON public.profiles FOR SELECT TO authenticated USING (
  id = auth.uid() OR public.has_role(auth.uid(),'super_admin')
  OR EXISTS (SELECT 1 FROM public.user_roles me JOIN public.user_roles them ON them.school_id=me.school_id
     WHERE me.user_id=auth.uid() AND me.role='school_admin' AND them.user_id=profiles.id)
  OR EXISTS (SELECT 1 FROM public.buses b WHERE b.driver_id=profiles.id AND public.parent_can_see_bus(auth.uid(), b.id))
  OR EXISTS (SELECT 1 FROM public.student_guardians g JOIN public.students s ON s.id=g.student_id
     WHERE g.parent_id=profiles.id AND (public.is_school_admin(auth.uid(), s.school_id) OR public.is_bus_driver(auth.uid(), s.bus_id))));
CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "roles read" ON public.user_roles FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin') OR public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "routes read" ON public.routes FOR SELECT TO authenticated USING (public.can_see_route(auth.uid(), id));
CREATE POLICY "routes admin" ON public.routes FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), school_id)) WITH CHECK (public.is_school_admin(auth.uid(), school_id));
CREATE POLICY "stops read" ON public.stops FOR SELECT TO authenticated USING (public.can_see_route(auth.uid(), route_id));
CREATE POLICY "stops admin" ON public.stops FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), public.route_school(route_id))) WITH CHECK (public.is_school_admin(auth.uid(), public.route_school(route_id)));

CREATE POLICY "buses read" ON public.buses FOR SELECT TO authenticated USING (
  public.is_school_member(auth.uid(), school_id) OR driver_id = auth.uid() OR public.parent_can_see_bus(auth.uid(), id));
CREATE POLICY "buses admin" ON public.buses FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), school_id)) WITH CHECK (public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "maint admin" ON public.maintenance_records FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), public.bus_school(bus_id))) WITH CHECK (public.is_school_admin(auth.uid(), public.bus_school(bus_id)));

CREATE POLICY "students read" ON public.students FOR SELECT TO authenticated USING (
  public.is_school_admin(auth.uid(), school_id) OR public.is_guardian(auth.uid(), id) OR public.is_bus_driver(auth.uid(), bus_id));
CREATE POLICY "students admin" ON public.students FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), school_id)) WITH CHECK (public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "guardians read" ON public.student_guardians FOR SELECT TO authenticated USING (
  parent_id = auth.uid() OR public.is_school_admin(auth.uid(), public.student_school(student_id)));
CREATE POLICY "guardians admin" ON public.student_guardians FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), public.student_school(student_id))) WITH CHECK (public.is_school_admin(auth.uid(), public.student_school(student_id)));

CREATE POLICY "trips read"
ON public.trips
FOR SELECT
TO authenticated
USING (
  driver_id = auth.uid()
  OR public.is_bus_driver(auth.uid(), bus_id)
  OR public.is_school_admin(auth.uid(), public.bus_school(bus_id))
  OR public.parent_can_see_bus(auth.uid(), bus_id)
);

CREATE POLICY "trips driver insert"
ON public.trips
FOR INSERT
TO authenticated
WITH CHECK (
  driver_id = auth.uid()
  AND public.is_bus_driver(auth.uid(), bus_id)
);

CREATE POLICY "trips driver update"
ON public.trips
FOR UPDATE
TO authenticated
USING (
  driver_id = auth.uid()
  AND public.is_bus_driver(auth.uid(), bus_id)
)
WITH CHECK (
  driver_id = auth.uid()
  AND public.is_bus_driver(auth.uid(), bus_id)
);

CREATE POLICY "loc read" ON public.bus_locations FOR SELECT TO authenticated USING (
  public.is_school_admin(auth.uid(), public.bus_school(bus_id)) OR public.is_bus_driver(auth.uid(), bus_id) OR public.parent_can_see_bus(auth.uid(), bus_id));
CREATE POLICY "loc driver insert" ON public.bus_locations FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.trips t WHERE t.id=trip_id AND t.bus_id=bus_locations.bus_id AND t.driver_id=auth.uid() AND t.ended_at IS NULL));

CREATE POLICY "boarding read" ON public.boarding_events FOR SELECT TO authenticated USING (
  public.is_guardian(auth.uid(), student_id) OR public.is_school_admin(auth.uid(), public.student_school(student_id)) OR recorded_by = auth.uid());

CREATE POLICY "notif own" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notif own update" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "notif own delete" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "alerts read" ON public.alerts FOR SELECT TO authenticated USING (public.is_school_admin(auth.uid(), school_id) OR public.is_bus_driver(auth.uid(), bus_id));
CREATE POLICY "alerts admin" ON public.alerts FOR UPDATE TO authenticated USING (public.is_school_admin(auth.uid(), school_id)) WITH CHECK (public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "ann read" ON public.announcements FOR SELECT TO authenticated USING (
  public.is_school_member(auth.uid(), school_id)
  OR EXISTS (SELECT 1 FROM public.student_guardians g JOIN public.students s ON s.id=g.student_id WHERE g.parent_id=auth.uid() AND s.school_id=announcements.school_id));
CREATE POLICY "ann admin" ON public.announcements FOR ALL TO authenticated USING (public.is_school_admin(auth.uid(), school_id)) WITH CHECK (public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "support own" ON public.support_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin') OR public.is_school_admin(auth.uid(), school_id));
CREATE POLICY "support insert" ON public.support_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "support manage" ON public.support_requests FOR UPDATE TO authenticated USING (public.has_role(auth.uid(),'super_admin') OR public.is_school_admin(auth.uid(), school_id));

CREATE POLICY "audit read"
ON public.audit_logs
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'super_admin')
  OR public.is_school_admin(auth.uid(), school_id)
);

-- PROFILE ON SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles(id, full_name, phone)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)), NEW.phone)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- NOTIFY HELPERS
CREATE OR REPLACE FUNCTION public.notify_bus_parents(_bus_id uuid, _trip_id uuid, _kind text, _title text, _body text, _severity text DEFAULT 'info')
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.notifications(user_id, student_id, trip_id, kind, title, body, severity)
  SELECT g.parent_id, s.id, _trip_id, _kind, _title, replace(COALESCE(_body,''),'{child}', s.full_name), _severity
  FROM public.students s JOIN public.student_guardians g ON g.student_id=s.id WHERE s.bus_id=_bus_id
$$;
CREATE OR REPLACE FUNCTION public.notify_student_parents(_student_id uuid, _trip_id uuid, _kind text, _title text, _body text, _severity text DEFAULT 'info')
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.notifications(user_id, student_id, trip_id, kind, title, body, severity)
  SELECT g.parent_id, _student_id, _trip_id, _kind, _title, _body, _severity FROM public.student_guardians g WHERE g.student_id=_student_id
$$;
REVOKE EXECUTE ON FUNCTION public.notify_bus_parents(uuid,uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_student_parents(uuid,uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.haversine_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
RETURNS double precision LANGUAGE sql IMMUTABLE AS $$
  SELECT 2*6371000*asin(sqrt(power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2)))
$$;

-- TRIP START / END notifications
CREATE OR REPLACE FUNCTION public.on_trip_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.direction='to_school' THEN
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'trip_started', 'Bus started its journey', 'The school bus for {child} has started the morning trip.');
    ELSE
      NEW.status := 'returning_home';
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'return_started', 'Return journey started', 'The bus has left school with {child} heading home.');
    END IF;
    INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id) VALUES (NEW.driver_id, public.bus_school(NEW.bus_id), 'trip.start', 'trip', NEW.id::text);
  ELSIF TG_OP='UPDATE' THEN
    IF NEW.delay_reason IS DISTINCT FROM OLD.delay_reason AND NEW.delay_reason IS NOT NULL THEN
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'delay', 'Bus delayed', 'Delay reported: ' || NEW.delay_reason, 'warning');
    END IF;
    IF NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL THEN
      NEW.status := 'completed';
      INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id) VALUES (NEW.driver_id, public.bus_school(NEW.bus_id), 'trip.end', 'trip', NEW.id::text);
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trip_before_insert BEFORE INSERT ON public.trips FOR EACH ROW EXECUTE FUNCTION public.on_trip_change();
CREATE TRIGGER trip_before_update BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.on_trip_change();

-- GEOFENCE on each location
CREATE OR REPLACE FUNCTION public.on_bus_location() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.trips; sch public.schools; b public.buses; st record; d double precision;
BEGIN
  SELECT * INTO t FROM public.trips WHERE id=NEW.trip_id;
  SELECT * INTO b FROM public.buses WHERE id=NEW.bus_id;
  SELECT * INTO sch FROM public.schools WHERE id=b.school_id;
  UPDATE public.trips SET last_lat=NEW.lat, last_lng=NEW.lng, last_speed=NEW.speed, last_heading=NEW.heading, last_update_at=NEW.recorded_at WHERE id=t.id;

  IF NEW.speed > b.speed_limit_kmh AND NOT EXISTS (SELECT 1 FROM public.alerts WHERE trip_id=t.id AND kind='overspeed' AND created_at > now()-interval '5 minutes') THEN
    INSERT INTO public.alerts(school_id,bus_id,trip_id,kind,message) VALUES (b.school_id,b.id,t.id,'overspeed', 'Bus '||b.bus_number||' at '||round(NEW.speed::numeric)||' km/h');
  END IF;

  IF t.direction='to_school' THEN
    -- approaching stops (~5-10 min): within 1.5 km of a stop with students
    FOR st IN SELECT s.*, (SELECT count(*) FROM public.students x WHERE x.pickup_stop_id=s.id) AS n FROM public.stops s WHERE s.route_id=t.route_id AND s.seq>=t.next_stop_seq ORDER BY s.seq LOOP
      d := public.haversine_m(NEW.lat,NEW.lng,st.lat,st.lng);
      IF d < 1500 AND NOT EXISTS (SELECT 1 FROM public.notifications n WHERE n.trip_id=t.id AND n.kind='approaching_pickup:'||st.id) THEN
        INSERT INTO public.notifications(user_id, student_id, trip_id, kind, title, body)
        SELECT g.parent_id, x.id, t.id, 'approaching_pickup:'||st.id, 'Bus approaching pickup point', 'Bus is about '||greatest(1,round(d/400))||' min from '||st.name||'. Please have '||x.full_name||' ready.'
        FROM public.students x JOIN public.student_guardians g ON g.student_id=x.id WHERE x.pickup_stop_id=st.id AND x.bus_id=b.id;
        UPDATE public.trips SET status='approaching_pickup' WHERE id=t.id AND status IN ('on_route','student_picked_up');
      END IF;
      IF d < st.geofence_m THEN
        UPDATE public.trips SET next_stop_seq=st.seq+1 WHERE id=t.id;
      END IF;
      EXIT;
    END LOOP;
    d := public.haversine_m(NEW.lat,NEW.lng,sch.lat,sch.lng);
    IF d < 1500 AND t.status NOT IN ('approaching_school','reached_school') THEN
      UPDATE public.trips SET status='approaching_school' WHERE id=t.id;
    END IF;
    IF d < sch.geofence_m AND t.status <> 'reached_school' THEN
      UPDATE public.trips SET status='reached_school' WHERE id=t.id;
      PERFORM public.notify_bus_parents(b.id, t.id, 'reached_school', 'Bus reached school', 'The bus carrying {child} has arrived at '||sch.name||'.');
    END IF;
  ELSE
    FOR st IN SELECT s.* FROM public.stops s WHERE s.route_id=t.route_id ORDER BY s.seq LOOP
      d := public.haversine_m(NEW.lat,NEW.lng,st.lat,st.lng);
      IF d < 1500 AND NOT EXISTS (SELECT 1 FROM public.notifications n WHERE n.trip_id=t.id AND n.kind='approaching_drop:'||st.id) THEN
        INSERT INTO public.notifications(user_id, student_id, trip_id, kind, title, body)
        SELECT g.parent_id, x.id, t.id, 'approaching_drop:'||st.id, 'Bus approaching drop-off', 'Bus is a few minutes from '||st.name||' with '||x.full_name||'.'
        FROM public.students x JOIN public.student_guardians g ON g.student_id=x.id WHERE x.drop_stop_id=st.id AND x.bus_id=b.id;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bus_location_after_insert AFTER INSERT ON public.bus_locations FOR EACH ROW EXECUTE FUNCTION public.on_bus_location();

-- BOARDING verification RPC
CREATE OR REPLACE FUNCTION public.record_boarding(_qr_token text, _student_id uuid, _event public.boarding_event_type, _method text DEFAULT 'manual', _occurred_at timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.students; t public.trips; sch_name text;
BEGIN
  IF _qr_token IS NOT NULL THEN SELECT * INTO s FROM public.students WHERE qr_token=_qr_token;
  ELSE SELECT * INTO s FROM public.students WHERE id=_student_id; END IF;
  IF s.id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Student not found'); END IF;
  IF NOT public.is_bus_driver(auth.uid(), s.bus_id) THEN
    RETURN jsonb_build_object('ok',false,'error',s.full_name||' is not assigned to your bus');
  END IF;
  SELECT * INTO t FROM public.trips WHERE bus_id=s.bus_id AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1;
  IF t.id IS NULL THEN RETURN jsonb_build_object('ok',false,'error','Start a trip first'); END IF;
  INSERT INTO public.boarding_events(trip_id, student_id, bus_id, event, method, recorded_by, occurred_at)
  VALUES (t.id, s.id, s.bus_id, _event, _method, auth.uid(), COALESCE(_occurred_at, now()));
  SELECT name INTO sch_name FROM public.schools WHERE id=s.school_id;
  IF _event='boarded' THEN
    PERFORM public.notify_student_parents(s.id, t.id, 'boarded', s.full_name||' boarded the bus', 'Verified by '||_method||' at '||to_char(COALESCE(_occurred_at,now()) AT TIME ZONE 'Asia/Kolkata','HH12:MI AM')||'.');
    IF t.direction='to_school' THEN UPDATE public.trips SET status='student_picked_up' WHERE id=t.id AND status IN ('on_route','approaching_pickup'); END IF;
  ELSIF _event='dropped' THEN
    PERFORM public.notify_student_parents(s.id, t.id, 'dropped', CASE WHEN t.direction='to_school' THEN s.full_name||' was dropped at school' ELSE s.full_name||' left the bus' END, 'Recorded at '||to_char(COALESCE(_occurred_at,now()) AT TIME ZONE 'Asia/Kolkata','HH12:MI AM')||'.');
  ELSE
    PERFORM public.notify_student_parents(s.id, t.id, 'absent', s.full_name||' did not board', 'The driver marked '||s.full_name||' as not boarding today. Contact '||sch_name||' if unexpected.', 'warning');
  END IF;
  INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id, details) VALUES (auth.uid(), s.school_id, 'boarding.'||_event, 'student', s.id::text, jsonb_build_object('method',_method,'trip',t.id));
  RETURN jsonb_build_object('ok',true,'student',s.full_name,'event',_event);
END $$;
REVOKE EXECUTE ON FUNCTION public.record_boarding(text,uuid,public.boarding_event_type,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_boarding(text,uuid,public.boarding_event_type,text,timestamptz) TO authenticated;

-- SOS
CREATE OR REPLACE FUNCTION public.raise_sos(_bus_id uuid, _message text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid; sid uuid;
BEGIN
  IF NOT (public.is_bus_driver(auth.uid(), _bus_id) OR public.is_school_admin(auth.uid(), public.bus_school(_bus_id))) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  sid := public.bus_school(_bus_id);
  SELECT id INTO t FROM public.trips WHERE bus_id=_bus_id AND ended_at IS NULL LIMIT 1;
  INSERT INTO public.alerts(school_id,bus_id,trip_id,kind,message) VALUES (sid,_bus_id,t,'sos',_message);
  PERFORM public.notify_bus_parents(_bus_id, t, 'emergency', 'Emergency alert', COALESCE(_message,'An emergency was reported on the bus. The school has been notified.'), 'critical');
  INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id) VALUES (auth.uid(), sid, 'sos', 'bus', _bus_id::text);
END $$;
REVOKE EXECUTE ON FUNCTION public.raise_sos(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.raise_sos(uuid,text) TO authenticated;

-- announcements → notify parents
CREATE OR REPLACE FUNCTION public.on_announcement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications(user_id, kind, title, body)
  SELECT DISTINCT g.parent_id, 'announcement', NEW.title, NEW.body FROM public.student_guardians g JOIN public.students s ON s.id=g.student_id WHERE s.school_id=NEW.school_id;
  RETURN NEW;
END $$;
CREATE TRIGGER announcement_after_insert AFTER INSERT ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.on_announcement();

-- DEMO: assign the signed-in user a role inside the demo school only
CREATE OR REPLACE FUNCTION public.join_demo(_role public.app_role)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sid uuid;
  uid uuid := auth.uid();
  bid uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first';
  END IF;

  IF _role = 'super_admin' THEN
    RAISE EXCEPTION 'Super Admin access cannot be self-assigned';
  END IF;

  SELECT id INTO sid
  FROM public.schools
  WHERE is_demo = true
  LIMIT 1;

  IF sid IS NULL THEN
    RAISE EXCEPTION 'Demo mode is disabled';
  END IF;

  IF _role = 'school_admin' THEN
    INSERT INTO public.user_roles(user_id, role, school_id)
    VALUES (uid, 'school_admin', sid)
    ON CONFLICT DO NOTHING;

  ELSIF _role = 'driver' THEN
    INSERT INTO public.user_roles(user_id, role, school_id)
    VALUES (uid, 'driver', sid)
    ON CONFLICT DO NOTHING;

    SELECT id INTO bid
    FROM public.buses
    WHERE school_id = sid
    ORDER BY bus_number
    LIMIT 1;

    IF bid IS NOT NULL THEN
      UPDATE public.buses SET driver_id = uid WHERE id = bid;
    END IF;

    UPDATE public.profiles
    SET licence_number = COALESCE(licence_number, 'DEMO-LICENCE'),
        licence_expiry = COALESCE(licence_expiry, current_date + 400)
    WHERE id = uid;

  ELSIF _role = 'parent' THEN
    INSERT INTO public.user_roles(user_id, role, school_id)
    VALUES (uid, 'parent', sid)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.student_guardians(student_id, parent_id, relation)
    SELECT id, uid, 'Parent'
    FROM public.students
    WHERE school_id = sid
      AND student_code IN ('GIS-1001', 'GIS-1004')
    ON CONFLICT DO NOTHING;

    INSERT INTO public.notifications(user_id, kind, title, body)
    VALUES (
      uid,
      'welcome',
      'Welcome to the demo school bus application',
      'You can now explore the demo parent dashboard.'
    );

  ELSE
    RAISE EXCEPTION 'Invalid demo role';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_demo(public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_demo(public.app_role) TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.boarding_events;

-- SEED DEMO DATA (Kolkata)
INSERT INTO public.schools(id,name,address,phone,email,lat,lng,plan,billing_cycle,is_demo,trial_ends_at) VALUES
 ('11111111-1111-1111-1111-111111111111','Greenfield International School','Sector II, Salt Lake, Kolkata 700091','+91 33 4000 1234','transport@greenfield.edu.in',22.5800,88.4140,'growth','annual',true, now()+interval '365 days'),
 ('11111111-1111-1111-1111-111111111112','Riverside Public School','Ballygunge, Kolkata 700019','+91 33 4000 5678','office@riverside.edu.in',22.5270,88.3650,'trial','monthly',false, now()+interval '14 days'),
 ('11111111-1111-1111-1111-111111111113','St. Xavier Model Academy','New Town, Kolkata 700156','+91 33 4000 9999','admin@sxma.edu.in',22.5760,88.4790,'enterprise','annual',false, NULL);

INSERT INTO public.routes(id,school_id,name,distance_km) VALUES
 ('22222222-2222-2222-2222-222222222221','11111111-1111-1111-1111-111111111111','Route A – Ultadanga Loop',5.4),
 ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','Route B – Beleghata Line',6.8);

INSERT INTO public.stops(id,route_id,name,lat,lng,seq,morning_time,afternoon_time) VALUES
 ('33333333-3333-3333-3333-333333333331','22222222-2222-2222-2222-222222222221','Ultadanga Crossing',22.5953,88.3925,1,'07:10','14:50'),
 ('33333333-3333-3333-3333-333333333332','22222222-2222-2222-2222-222222222221','Bidhannagar Road',22.5880,88.4005,2,'07:20','14:40'),
 ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222221','City Centre Salt Lake',22.5878,88.4085,3,'07:30','14:30'),
 ('33333333-3333-3333-3333-333333333334','22222222-2222-2222-2222-222222222222','Kankurgachi',22.5785,88.3895,1,'07:05','14:55'),
 ('33333333-3333-3333-3333-333333333335','22222222-2222-2222-2222-222222222222','Beleghata CIT More',22.5660,88.3960,2,'07:15','14:45'),
 ('33333333-3333-3333-3333-333333333336','22222222-2222-2222-2222-222222222222','Karunamoyee',22.5730,88.4150,3,'07:28','14:32');

INSERT INTO public.buses(id,school_id,bus_number,registration_number,capacity,model,attendant_name,attendant_phone,route_id,speed_limit_kmh) VALUES
 ('44444444-4444-4444-4444-444444444441','11111111-1111-1111-1111-111111111111','Bus 07','WB 02 AK 4521',40,'Tata Starbus Ultra','Rina Das','+91 98300 11122','22222222-2222-2222-2222-222222222221',45),
 ('44444444-4444-4444-4444-444444444442','11111111-1111-1111-1111-111111111111','Bus 12','WB 04 BC 9087',32,'Ashok Leyland Lynx','Sanjay Pal','+91 98300 33344','22222222-2222-2222-2222-222222222222',45);

INSERT INTO public.students(school_id,student_code,full_name,class_name,section,bus_id,pickup_stop_id,drop_stop_id) VALUES
 ('11111111-1111-1111-1111-111111111111','GIS-1001','Aarav Sharma','5','B','44444444-4444-4444-4444-444444444441','33333333-3333-3333-3333-333333333332','33333333-3333-3333-3333-333333333332'),
 ('11111111-1111-1111-1111-111111111111','GIS-1002','Ishita Banerjee','7','A','44444444-4444-4444-4444-444444444441','33333333-3333-3333-3333-333333333331','33333333-3333-3333-3333-333333333331'),
 ('11111111-1111-1111-1111-111111111111','GIS-1003','Rohan Gupta','3','C','44444444-4444-4444-4444-444444444441','33333333-3333-3333-3333-333333333333','33333333-3333-3333-3333-333333333333'),
 ('11111111-1111-1111-1111-111111111111','GIS-1004','Diya Sharma','2','A','44444444-4444-4444-4444-444444444441','33333333-3333-3333-3333-333333333332','33333333-3333-3333-3333-333333333332'),
 ('11111111-1111-1111-1111-111111111111','GIS-1005','Kabir Sen','6','B','44444444-4444-4444-4444-444444444442','33333333-3333-3333-3333-333333333334','33333333-3333-3333-3333-333333333334'),
 ('11111111-1111-1111-1111-111111111111','GIS-1006','Ananya Roy','8','A','44444444-4444-4444-4444-444444444442','33333333-3333-3333-3333-333333333335','33333333-3333-3333-3333-333333333335'),
 ('11111111-1111-1111-1111-111111111111','GIS-1007','Vihaan Mukherjee','4','D','44444444-4444-4444-4444-444444444442','33333333-3333-3333-3333-333333333336','33333333-3333-3333-3333-333333333336');

INSERT INTO public.announcements(school_id,title,body) VALUES
 ('11111111-1111-1111-1111-111111111111','Durga Puja holidays','School buses will not run from 20 to 27 October. Regular service resumes on the 28th.');
INSERT INTO public.maintenance_records(bus_id,description,service_date,next_due,cost) VALUES
 ('44444444-4444-4444-4444-444444444441','Brake pads replaced, full service',current_date-20,current_date+70,8500),
 ('44444444-4444-4444-4444-444444444442','Tyre rotation & AC service',current_date-45,current_date+15,4200);
