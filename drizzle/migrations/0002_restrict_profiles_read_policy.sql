DROP POLICY IF EXISTS "profiles read" ON public.profiles;

CREATE POLICY "profiles read own or project connector"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR EXISTS (
      SELECT 1
      FROM public.integrations i
      WHERE i.connected_by = profiles.id
        AND public.can_view_project(i.project_id)
    )
  );