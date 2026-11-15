
CREATE POLICY "photos admin all" ON storage.objects FOR ALL TO authenticated
USING (bucket_id='photos' AND public.is_school_admin(auth.uid(), ((storage.foldername(name))[1])::uuid))
WITH CHECK (bucket_id='photos' AND public.is_school_admin(auth.uid(), ((storage.foldername(name))[1])::uuid));
CREATE POLICY "photos linked read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='photos' AND EXISTS (SELECT 1 FROM public.students s WHERE s.photo_path = storage.objects.name AND (public.is_guardian(auth.uid(), s.id) OR public.is_bus_driver(auth.uid(), s.bus_id))));
