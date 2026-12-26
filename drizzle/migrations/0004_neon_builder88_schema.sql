-- Builder88 schema for Neon Managed Auth + Data API.
-- Additive only: this migration never drops tables, policies, or existing rows.
-- Run on a disposable Neon child branch first; do not apply to production until
-- data migration and release verification are complete.

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL DEFAULT 'Untitled app',
  description text,
  html text,
  style jsonb NOT NULL DEFAULT '{}'::jsonb,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  slug text UNIQUE,
  custom_domain text,
  plugins text[] NOT NULL DEFAULT '{}',
  skills text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_owner_updated_idx ON public.projects (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('viewer','editor')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, email)
);
CREATE INDEX IF NOT EXISTS project_members_project_idx ON public.project_members (project_id);

CREATE OR REPLACE FUNCTION public.project_role(_pid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _pid AND p.owner_id = auth.uid()) THEN 'owner'
    ELSE (
      SELECT pm.role
      FROM public.project_members pm
      WHERE pm.project_id = _pid
        AND lower(pm.email) = lower(COALESCE(auth.jwt()->>'email', ''))
      LIMIT 1
    )
  END
$$;
CREATE OR REPLACE FUNCTION public.can_view_project(_pid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.project_role(_pid) IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.can_edit_project(_pid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.project_role(_pid) IN ('owner','editor')
$$;

CREATE TABLE IF NOT EXISTS public.project_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  html text NOT NULL,
  prompt text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_versions_project_created_idx ON public.project_versions (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.project_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  path text NOT NULL UNIQUE,
  folder text NOT NULL CHECK (folder IN ('assets','uploads')),
  name text NOT NULL,
  content_type text NOT NULL DEFAULT 'application/octet-stream',
  size bigint NOT NULL CHECK (size >= 0 AND size <= 20971520),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_files_project_created_idx ON public.project_files (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  mode text NOT NULL DEFAULT 'build',
  suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_project_created_idx ON public.chat_messages (project_id, created_at);

CREATE TABLE IF NOT EXISTS public.page_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  visitor_id text,
  referrer text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_views_project_created_idx ON public.page_views (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  trigger_type text NOT NULL DEFAULT 'schedule',
  trigger_config text,
  action text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  run_count integer NOT NULL DEFAULT 0,
  action_type text NOT NULL DEFAULT 'none',
  action_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_status text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS automations_project_created_idx ON public.automations (project_id, created_at);

CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  provider text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  connected_by uuid,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, provider)
);
CREATE TABLE IF NOT EXISTS public.app_user_connections (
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
CREATE TABLE IF NOT EXISTS public.integration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  provider text NOT NULL,
  action text NOT NULL,
  status text NOT NULL DEFAULT 'ok',
  source text NOT NULL DEFAULT 'live',
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS integration_events_project_created_idx ON public.integration_events (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid(),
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
CREATE INDEX IF NOT EXISTS skills_visibility_uses_idx ON public.skills (visibility, uses DESC);

CREATE TABLE IF NOT EXISTS public.app_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  collection text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_records_lookup_idx ON public.app_records (project_id, collection, created_at DESC);

CREATE TABLE IF NOT EXISTS public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid,
  author_name text NOT NULL DEFAULT 'Builder88 Team',
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Productivity',
  html text NOT NULL,
  price_label text NOT NULL DEFAULT 'Free',
  price_fils integer CHECK (price_fils IS NULL OR price_fils >= 200),
  currency text NOT NULL DEFAULT 'AED',
  uses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.template_sources (
  template_id uuid PRIMARY KEY REFERENCES public.templates(id) ON DELETE CASCADE,
  html text NOT NULL
);
CREATE TABLE IF NOT EXISTS public.template_purchases (
  intent_id text PRIMARY KEY,
  template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.bump_template_uses(_tid uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.templates SET uses = uses + 1 WHERE id = _tid;
$$;
CREATE OR REPLACE FUNCTION public.bump_skill_uses(_sid uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.skills SET uses = uses + 1 WHERE id = _sid AND visibility = 'public';
$$;
CREATE OR REPLACE FUNCTION public.get_public_app(_slug text)
RETURNS TABLE(name text, description text, html text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.name, p.description, p.html
  FROM public.projects p
  WHERE p.slug = _slug AND p.published AND p.visibility = 'public' AND p.html IS NOT NULL;
$$;
CREATE OR REPLACE FUNCTION public.log_app_view(_slug text, _visitor text, _referrer text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.page_views (project_id, visitor_id, referrer)
  SELECT p.id, left(_visitor, 64), left(_referrer, 300)
  FROM public.projects p
  WHERE p.slug = _slug AND p.published AND p.visibility = 'public';
$$;
CREATE OR REPLACE FUNCTION public.project_id_from_path(_name text)
RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN split_part(_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN split_part(_name, '/', 1)::uuid
    ELSE NULL
  END
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles read own or project connector" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR EXISTS (
    SELECT 1 FROM public.integrations i
    WHERE i.connected_by = profiles.id AND public.can_view_project(i.project_id)
  ));
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE POLICY "projects view" ON public.projects FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.can_view_project(id));
CREATE POLICY "projects insert" ON public.projects FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "projects update" ON public.projects FOR UPDATE TO authenticated
  USING (public.can_edit_project(id)) WITH CHECK (public.can_edit_project(id));
CREATE POLICY "projects delete" ON public.projects FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE POLICY "members view" ON public.project_members FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "members insert" ON public.project_members FOR INSERT TO authenticated WITH CHECK (public.project_role(project_id) = 'owner');
CREATE POLICY "members update" ON public.project_members FOR UPDATE TO authenticated
  USING (public.project_role(project_id) = 'owner') WITH CHECK (public.project_role(project_id) = 'owner');
CREATE POLICY "members delete" ON public.project_members FOR DELETE TO authenticated USING (public.project_role(project_id) = 'owner');

CREATE POLICY "versions view" ON public.project_versions FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "versions insert" ON public.project_versions FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "versions delete" ON public.project_versions FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "chat view" ON public.chat_messages FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "chat insert" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "chat update" ON public.chat_messages FOR UPDATE TO authenticated
  USING (public.can_edit_project(project_id)) WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "chat delete" ON public.chat_messages FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "views view" ON public.page_views FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "auto view" ON public.automations FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "auto write" ON public.automations FOR ALL TO authenticated
  USING (public.can_edit_project(project_id)) WITH CHECK (public.can_edit_project(project_id));

CREATE POLICY "int view" ON public.integrations FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "int delete" ON public.integrations FOR DELETE TO authenticated USING (public.can_edit_project(project_id));
CREATE POLICY "events view" ON public.integration_events FOR SELECT TO authenticated USING (public.can_view_project(project_id));

CREATE POLICY "skills read" ON public.skills FOR SELECT TO authenticated USING (
  owner_id = auth.uid() OR visibility = 'public' OR EXISTS (
    SELECT 1 FROM public.projects p WHERE skills.id::text = ANY (p.skills) AND public.can_view_project(p.id)
  )
);
CREATE POLICY "skills insert" ON public.skills FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "skills update" ON public.skills FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "skills delete" ON public.skills FOR DELETE TO authenticated USING (owner_id = auth.uid());

CREATE POLICY "records view" ON public.app_records FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "records delete" ON public.app_records FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "files view" ON public.project_files FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "files insert" ON public.project_files FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "files delete" ON public.project_files FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

CREATE POLICY "tpl read" ON public.templates FOR SELECT TO anonymous, authenticated USING (true);
CREATE POLICY "tpl insert" ON public.templates FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "tpl update" ON public.templates FOR UPDATE TO authenticated USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY "tpl delete" ON public.templates FOR DELETE TO authenticated USING (author_id = auth.uid());

GRANT USAGE ON SCHEMA public TO anonymous, authenticated;
GRANT SELECT ON public.templates TO anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.projects, public.project_members,
  public.project_versions, public.chat_messages, public.automations, public.integrations,
  public.integration_events, public.skills, public.app_records, public.project_files, public.templates TO authenticated;
GRANT SELECT ON public.page_views TO authenticated;
GRANT EXECUTE ON FUNCTION public.project_role(uuid), public.can_view_project(uuid), public.can_edit_project(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_app(text), public.log_app_view(text, text, text) TO anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_template_uses(uuid), public.bump_skill_uses(uuid), public.project_id_from_path(text) TO authenticated;
