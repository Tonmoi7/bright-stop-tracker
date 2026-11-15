
CREATE OR REPLACE FUNCTION public.on_trip_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.direction<>'to_school' THEN NEW.status := 'returning_home'; END IF;
  ELSIF NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL THEN
    NEW.status := 'completed';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.after_trip_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.direction='to_school' THEN
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'trip_started', 'Bus started its journey', 'The school bus for {child} has started the morning trip.');
    ELSE
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'return_started', 'Return journey started', 'The bus has left school with {child} heading home.');
    END IF;
    INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id) VALUES (NEW.driver_id, public.bus_school(NEW.bus_id), 'trip.start', 'trip', NEW.id::text);
  ELSE
    IF NEW.delay_reason IS DISTINCT FROM OLD.delay_reason AND NEW.delay_reason IS NOT NULL THEN
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'delay', 'Bus delayed', 'Delay reported: ' || NEW.delay_reason, 'warning');
    END IF;
    IF NEW.ended_at IS NOT NULL AND OLD.ended_at IS NULL THEN
      PERFORM public.notify_bus_parents(NEW.bus_id, NEW.id, 'trip_completed', 'Trip completed', 'Today''s trip for {child} has ended. Live location sharing has stopped.');
      INSERT INTO public.audit_logs(actor_id, school_id, action, entity, entity_id) VALUES (NEW.driver_id, public.bus_school(NEW.bus_id), 'trip.end', 'trip', NEW.id::text);
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER trip_after_insert AFTER INSERT ON public.trips FOR EACH ROW EXECUTE FUNCTION public.after_trip_change();
CREATE TRIGGER trip_after_update AFTER UPDATE OF delay_reason, ended_at ON public.trips FOR EACH ROW EXECUTE FUNCTION public.after_trip_change();
