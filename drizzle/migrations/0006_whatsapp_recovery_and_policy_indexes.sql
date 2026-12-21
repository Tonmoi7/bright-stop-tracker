ALTER POLICY "preferences own" ON public.whatsapp_preferences USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()));
ALTER POLICY "outbox authorized" ON public.whatsapp_outbox USING(user_id=(select auth.uid()) OR public.is_school_admin((select auth.uid()),school_id) OR (select public.has_role((select auth.uid()),'super_admin')));
ALTER POLICY "inbox platform" ON public.whatsapp_webhook_events USING((select public.has_role((select auth.uid()),'super_admin')));
CREATE INDEX whatsapp_outbox_user_recent ON public.whatsapp_outbox(user_id,created_at DESC);
CREATE FUNCTION public.recover_whatsapp_events() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e record; n integer:=0;
BEGIN
FOR e IN SELECT delivery_id FROM public.whatsapp_webhook_events WHERE processed_at IS NULL ORDER BY last_attempt_at ASC NULLS FIRST,received_at LIMIT 5 FOR UPDATE SKIP LOCKED LOOP
UPDATE public.whatsapp_webhook_events SET last_attempt_at=now() WHERE delivery_id=e.delivery_id;
BEGIN
 PERFORM public.process_whatsapp_event(e.delivery_id); n:=n+1;
EXCEPTION WHEN OTHERS THEN UPDATE public.whatsapp_webhook_events SET processing_error=SQLERRM WHERE delivery_id=e.delivery_id;
END;
END LOOP;
RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.recover_whatsapp_events() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.recover_whatsapp_events() TO service_role;