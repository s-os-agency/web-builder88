-- Auth and RLS hardening for the isolated Neon preview path.
-- Additive security changes only: no rows or application tables are deleted.

-- Neon Managed Better Auth signs emailVerified into its JWT. Pending email invites
-- must not grant project access until the address is verified.
CREATE OR REPLACE FUNCTION public.project_role(_pid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = _pid AND p.owner_id = auth.uid()
    ) THEN 'owner'
    WHEN COALESCE(auth.jwt()->>'emailVerified', 'false') = 'true' THEN (
      SELECT pm.role
      FROM public.project_members pm
      WHERE pm.project_id = _pid
        AND lower(pm.email) = lower(COALESCE(auth.jwt()->>'email', ''))
      LIMIT 1
    )
    ELSE NULL
  END
$$;

-- Editors may update project content, but ownership is immutable through the
-- Data API so an editor cannot transfer a project by changing owner_id.
CREATE OR REPLACE FUNCTION public.prevent_project_owner_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.owner_id IS DISTINCT FROM NEW.owner_id THEN
    RAISE EXCEPTION 'project ownership cannot be changed by update';
  END IF;
  RETURN NEW;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.projects'::regclass
      AND tgname = 'projects_owner_id_immutable'
      AND NOT tgisinternal
  ) THEN
    CREATE TRIGGER projects_owner_id_immutable
      BEFORE UPDATE OF owner_id ON public.projects
      FOR EACH ROW EXECUTE FUNCTION public.prevent_project_owner_change();
  END IF;
END
$$;

-- Integration config can contain destination identifiers and addresses. Only the
-- project owner or the teammate who connected an integration may read it.
DROP POLICY IF EXISTS "int view" ON public.integrations;
CREATE POLICY "int view owner or connector" ON public.integrations FOR SELECT TO authenticated
  USING (
    connected_by = auth.uid()
    OR public.project_role(project_id) = 'owner'
  );

-- An editor may update/remove only their own connector row. The project owner
-- can administer rows while the connector identity remains explicit.
DROP POLICY IF EXISTS "integrations editor update own connector" ON public.integrations;
CREATE POLICY "integrations owner or connector update" ON public.integrations FOR UPDATE TO authenticated
  USING (
    public.can_edit_project(project_id)
    AND (connected_by = auth.uid() OR public.project_role(project_id) = 'owner')
  )
  WITH CHECK (
    public.can_edit_project(project_id)
    AND (connected_by = auth.uid() OR public.project_role(project_id) = 'owner')
  );

DROP POLICY IF EXISTS "int delete" ON public.integrations;
CREATE POLICY "integrations owner or connector delete" ON public.integrations FOR DELETE TO authenticated
  USING (
    public.can_edit_project(project_id)
    AND (connected_by = auth.uid() OR public.project_role(project_id) = 'owner')
  );
