-- Additive policies for the isolated Neon preview branch only.
-- No production application, data movement, or resource deletion is authorized.

-- Encrypted connector handles are visible only to their owning authenticated user.
CREATE POLICY "app user connections own rows" ON public.app_user_connections
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_connections TO authenticated;

-- Integration configuration may only be written by an editor who pins the
-- connector identity to themselves; existing readers retain can_view_project.
CREATE POLICY "integrations editor insert own connector" ON public.integrations
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_project(project_id) AND connected_by = auth.uid());
CREATE POLICY "integrations editor update own connector" ON public.integrations
  FOR UPDATE TO authenticated
  USING (public.can_edit_project(project_id))
  WITH CHECK (public.can_edit_project(project_id) AND connected_by = auth.uid());
GRANT INSERT, UPDATE ON public.integrations TO authenticated;

-- Allow authenticated editors to mutate app records through normal RLS.
CREATE POLICY "records editor insert" ON public.app_records
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "records editor update" ON public.app_records
  FOR UPDATE TO authenticated
  USING (public.can_edit_project(project_id))
  WITH CHECK (public.can_edit_project(project_id));
GRANT INSERT, UPDATE ON public.app_records TO authenticated;
