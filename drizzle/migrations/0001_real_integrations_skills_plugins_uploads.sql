
-- Per-project plugins and skills
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS plugins text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS skills text[] NOT NULL DEFAULT '{}';

-- Chat: attachments, editing goal cards, clearing chat
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE POLICY "chat update" ON public.chat_messages FOR UPDATE TO authenticated
  USING (public.can_edit_project(project_id)) WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "chat delete" ON public.chat_messages FOR DELETE TO authenticated
  USING (public.can_edit_project(project_id));

-- Integrations become real: written only by server code that pins connected_by to the caller
-- Preserve existing integration rows; uniqueness failures must stop for review rather than wipe data.
ALTER TABLE public.integrations ADD COLUMN IF NOT EXISTS config jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.integrations ADD COLUMN IF NOT EXISTS connected_by uuid;
ALTER TABLE public.integrations ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS integrations_project_provider_key ON public.integrations (project_id, provider);
DROP POLICY IF EXISTS "int insert" ON public.integrations;
REVOKE INSERT, UPDATE ON public.integrations FROM authenticated, anon;
GRANT SELECT, DELETE ON public.integrations TO authenticated;
GRANT ALL ON public.integrations TO service_role;

-- Each Build88 user's own encrypted connector handle (server only)
CREATE TABLE public.app_user_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  connector_id text NOT NULL,
  connection_key_ciphertext text NOT NULL,
  account_label text,
  reconnect_required boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_connections TO service_role;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;

-- Activity log of real data exchanged with connected tools
CREATE TABLE public.integration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  provider text NOT NULL,
  action text NOT NULL,
  status text NOT NULL DEFAULT 'ok',
  source text NOT NULL DEFAULT 'live',
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX integration_events_project_idx ON public.integration_events (project_id, created_at DESC);
GRANT SELECT ON public.integration_events TO authenticated;
GRANT ALL ON public.integration_events TO service_role;
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "events view" ON public.integration_events FOR SELECT TO authenticated
  USING (public.can_view_project(project_id));

-- Automations run real actions
ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS action_type text NOT NULL DEFAULT 'none';
ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS action_config jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS last_status text;
ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS last_error text;
GRANT ALL ON public.automations TO service_role;

-- Skills: reusable instructions for the AI
CREATE TABLE public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL CHECK (name ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  instructions text NOT NULL,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  author_name text NOT NULL DEFAULT 'A maker',
  uses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.skills TO authenticated;
GRANT ALL ON public.skills TO service_role;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
CREATE POLICY "skills read" ON public.skills FOR SELECT TO authenticated USING (
  owner_id = auth.uid() OR visibility = 'public'
  OR EXISTS (SELECT 1 FROM public.projects p WHERE skills.id::text = ANY (p.skills) AND public.can_view_project(p.id))
);
CREATE POLICY "skills insert" ON public.skills FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "skills update" ON public.skills FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "skills delete" ON public.skills FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.bump_skill_uses(_sid uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE skills SET uses = uses + 1 WHERE id = _sid AND visibility = 'public';
$$;

-- Cloud data plugin: records shared by everyone using a generated app (written by server code)
CREATE TABLE public.app_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  collection text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_records_lookup_idx ON public.app_records (project_id, collection, created_at DESC);
GRANT SELECT, DELETE ON public.app_records TO authenticated;
GRANT ALL ON public.app_records TO service_role;
ALTER TABLE public.app_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "records view" ON public.app_records FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "records delete" ON public.app_records FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

-- File storage: paths are <project id>/<folder>/<file>
CREATE OR REPLACE FUNCTION public.project_id_from_path(_name text)
RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN split_part(_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN split_part(_name, '/', 1)::uuid ELSE NULL END
$$;

CREATE POLICY "b88 files upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'build88-files' AND split_part(name, '/', 2) = 'assets'
  AND public.can_edit_project(public.project_id_from_path(name))
);
CREATE POLICY "b88 files read" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'build88-files' AND public.can_view_project(public.project_id_from_path(name))
);
CREATE POLICY "b88 files delete" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'build88-files' AND public.can_edit_project(public.project_id_from_path(name))
);
