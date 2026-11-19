
DROP POLICY "trips read" ON public.trips;
CREATE POLICY "trips read" ON public.trips FOR SELECT TO authenticated USING (
  driver_id = auth.uid() OR public.is_bus_driver(auth.uid(), bus_id) OR public.is_school_admin(auth.uid(), public.bus_school(bus_id)) OR public.parent_can_see_bus(auth.uid(), bus_id));
DROP POLICY "trips driver update" ON public.trips;
CREATE POLICY "trips driver update" ON public.trips FOR UPDATE TO authenticated
  USING (driver_id = auth.uid() OR public.is_bus_driver(auth.uid(), bus_id))
  WITH CHECK (driver_id = auth.uid() OR public.is_bus_driver(auth.uid(), bus_id));

CREATE OR REPLACE FUNCTION public.join_demo(_role public.app_role)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid; uid uuid := auth.uid(); bid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT id INTO sid FROM public.schools WHERE is_demo LIMIT 1;
  IF sid IS NULL THEN RAISE EXCEPTION 'Demo mode is disabled'; END IF;
  IF _role='super_admin' THEN
    INSERT INTO public.user_roles(user_id, role, school_id) VALUES (uid,'super_admin',NULL) ON CONFLICT DO NOTHING;
  ELSIF _role='school_admin' THEN
    INSERT INTO public.user_roles(user_id, role, school_id) VALUES (uid,'school_admin',sid) ON CONFLICT DO NOTHING;
  ELSIF _role='driver' THEN
    INSERT INTO public.user_roles(user_id, role, school_id) VALUES (uid,'driver',sid) ON CONFLICT DO NOTHING;
    SELECT id INTO bid FROM public.buses WHERE school_id=sid ORDER BY bus_number LIMIT 1;
    UPDATE public.trips SET ended_at=now() WHERE bus_id=bid AND ended_at IS NULL AND driver_id<>uid;
    UPDATE public.buses SET driver_id=uid WHERE id=bid;
    UPDATE public.profiles SET licence_number=COALESCE(licence_number,'WB-0120230045678'), licence_expiry=COALESCE(licence_expiry, current_date + 400) WHERE id=uid;
  ELSE
    INSERT INTO public.user_roles(user_id, role, school_id) VALUES (uid,'parent',sid) ON CONFLICT DO NOTHING;
    INSERT INTO public.student_guardians(student_id, parent_id, relation)
      SELECT id, uid, 'Parent' FROM public.students WHERE school_id=sid AND student_code IN ('GIS-1001','GIS-1004') ON CONFLICT DO NOTHING;
    INSERT INTO public.notifications(user_id, kind, title, body) VALUES (uid,'welcome','Welcome to Smart School Bus','You can now track Aarav and Diya''s bus in real time.');
  END IF;
END $$;
