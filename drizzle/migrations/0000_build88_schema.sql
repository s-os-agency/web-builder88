CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles update own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "profiles insert own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)), NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Untitled app',
  description text,
  html text,
  style jsonb NOT NULL DEFAULT '{}'::jsonb,
  visibility text NOT NULL DEFAULT 'private',
  published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  slug text UNIQUE,
  custom_domain text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;

CREATE TABLE public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'editor',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, email)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_members TO authenticated;
GRANT ALL ON public.project_members TO service_role;

CREATE OR REPLACE FUNCTION public.project_role(_pid uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM projects WHERE id = _pid AND owner_id = auth.uid()) THEN 'owner'
    ELSE (SELECT role FROM project_members WHERE project_id = _pid AND lower(email) = lower(auth.jwt()->>'email') LIMIT 1)
  END
$$;
CREATE OR REPLACE FUNCTION public.can_view_project(_pid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.project_role(_pid) IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.can_edit_project(_pid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.project_role(_pid) IN ('owner','editor')
$$;

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "projects view" ON public.projects FOR SELECT TO authenticated USING (owner_id = auth.uid() OR public.can_view_project(id));
CREATE POLICY "projects insert" ON public.projects FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "projects update" ON public.projects FOR UPDATE TO authenticated USING (public.can_edit_project(id));
CREATE POLICY "projects delete" ON public.projects FOR DELETE TO authenticated USING (owner_id = auth.uid());

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members view" ON public.project_members FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "members insert" ON public.project_members FOR INSERT TO authenticated WITH CHECK (public.project_role(project_id) = 'owner');
CREATE POLICY "members update" ON public.project_members FOR UPDATE TO authenticated USING (public.project_role(project_id) = 'owner');
CREATE POLICY "members delete" ON public.project_members FOR DELETE TO authenticated USING (public.project_role(project_id) = 'owner');

CREATE TABLE public.project_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  html text NOT NULL,
  prompt text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.project_versions TO authenticated;
GRANT ALL ON public.project_versions TO service_role;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "versions view" ON public.project_versions FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "versions insert" ON public.project_versions FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));

CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  mode text NOT NULL DEFAULT 'build',
  suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chat view" ON public.chat_messages FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "chat insert" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));

CREATE TABLE public.page_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  visitor_id text,
  referrer text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.page_views TO authenticated;
GRANT ALL ON public.page_views TO service_role;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "views view" ON public.page_views FOR SELECT TO authenticated USING (public.can_view_project(project_id));

CREATE TABLE public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  trigger_type text NOT NULL DEFAULT 'schedule',
  trigger_config text,
  action text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  run_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automations TO authenticated;
GRANT ALL ON public.automations TO service_role;
ALTER TABLE public.automations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auto view" ON public.automations FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "auto write" ON public.automations FOR ALL TO authenticated USING (public.can_edit_project(project_id)) WITH CHECK (public.can_edit_project(project_id));

CREATE TABLE public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  provider text NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, provider)
);
GRANT SELECT, INSERT, DELETE ON public.integrations TO authenticated;
GRANT ALL ON public.integrations TO service_role;
ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "int view" ON public.integrations FOR SELECT TO authenticated USING (public.can_view_project(project_id));
CREATE POLICY "int insert" ON public.integrations FOR INSERT TO authenticated WITH CHECK (public.can_edit_project(project_id));
CREATE POLICY "int delete" ON public.integrations FOR DELETE TO authenticated USING (public.can_edit_project(project_id));

CREATE TABLE public.templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid,
  author_name text NOT NULL DEFAULT 'Build88 Team',
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Productivity',
  html text NOT NULL,
  price_label text NOT NULL DEFAULT 'Free',
  uses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.templates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.templates TO authenticated;
GRANT ALL ON public.templates TO service_role;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tpl read" ON public.templates FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "tpl insert" ON public.templates FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
CREATE POLICY "tpl update" ON public.templates FOR UPDATE TO authenticated USING (author_id = auth.uid());
CREATE POLICY "tpl delete" ON public.templates FOR DELETE TO authenticated USING (author_id = auth.uid());

CREATE OR REPLACE FUNCTION public.bump_template_uses(_tid uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE templates SET uses = uses + 1 WHERE id = _tid;
$$;
GRANT EXECUTE ON FUNCTION public.bump_template_uses(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_app(_slug text) RETURNS TABLE(name text, description text, html text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT name, description, html FROM projects WHERE slug = _slug AND published AND visibility = 'public' AND html IS NOT NULL;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_app(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_app_view(_slug text, _visitor text, _referrer text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO page_views (project_id, visitor_id, referrer)
  SELECT id, left(_visitor, 64), left(_referrer, 300) FROM projects WHERE slug = _slug AND published AND visibility = 'public';
$$;
GRANT EXECUTE ON FUNCTION public.log_app_view(text, text, text) TO anon, authenticated;

INSERT INTO public.templates (name, description, category, html, price_label, uses) VALUES
('Habit Tracker', 'Track daily habits with streaks and a weekly grid.', 'Productivity', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Habits</title><style>body{font-family:system-ui;background:#0b2230;color:#e8f4f2;margin:0;padding:24px}h1{margin:0 0 16px}.row{display:flex;gap:8px;align-items:center;background:#0e3445;padding:12px;border-radius:12px;margin-bottom:8px}.row span{flex:1}button{background:#38e1c4;border:0;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer}input{padding:10px;border-radius:8px;border:0;flex:1}.d{width:22px;height:22px;border-radius:6px;background:#164a5e;cursor:pointer}.d.on{background:#38e1c4}</style></head><body><h1>Habit Tracker</h1><div style="display:flex;gap:8px;margin-bottom:16px"><input id="n" placeholder="New habit"><button onclick="add()">Add</button></div><div id="list"></div><script>let h=JSON.parse(localStorage.h||"[]");function save(){localStorage.h=JSON.stringify(h);r()}function add(){const v=n.value.trim();if(!v)return;h.push({name:v,days:[0,0,0,0,0,0,0]});n.value="";save()}function r(){list.innerHTML=h.map((x,i)=>`<div class="row"><span>${x.name}</span>${x.days.map((d,j)=>`<div class="d ${d?"on":""}" onclick="h[${i}].days[${j}]^=1;save()"></div>`).join("")}</div>`).join("")||"<p>No habits yet.</p>"}r()</script></body></html>', 'Free', 128),
('Team Kanban', 'Drag-free kanban with To do, Doing and Done columns.', 'Productivity', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kanban</title><style>body{font-family:system-ui;background:#f4f7f6;margin:0;padding:24px;color:#102a35}.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}.col{background:#fff;border-radius:14px;padding:14px;box-shadow:0 2px 10px #0001}.card{background:#e8f4f2;border-radius:10px;padding:10px;margin:8px 0;display:flex;justify-content:space-between}button{border:0;background:#0e3445;color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}input{width:100%;padding:8px;border:1px solid #ccd;border-radius:8px;box-sizing:border-box}</style></head><body><h1>Team Kanban</h1><div class="cols" id="b"></div><script>const C=["To do","Doing","Done"];let t=JSON.parse(localStorage.k||"[]");function s(){localStorage.k=JSON.stringify(t);r()}function r(){b.innerHTML=C.map((c,i)=>`<div class="col"><h3>${c}</h3>${t.filter(x=>x.c==i).map(x=>`<div class="card"><span>${x.t}</span>${i<2?`<button onclick="mv(${x.id})">→</button>`:`<button onclick="del(${x.id})">✕</button>`}</div>`).join("")}${i==0?`<input placeholder="Add task + Enter" onkeydown="if(event.key==\"Enter\"&&this.value){t.push({id:Date.now(),t:this.value,c:0});s()}">`:""}</div>`).join("")}function mv(id){t.find(x=>x.id==id).c++;s()}function del(id){t=t.filter(x=>x.id!=id);s()}r()</script></body></html>', 'Free', 94),
('Expense Splitter', 'Split shared costs between friends instantly.', 'Finance', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Split</title><style>body{font-family:system-ui;max-width:520px;margin:auto;padding:24px;background:#071a24;color:#e8f4f2}input,button{padding:10px;border-radius:8px;border:0;margin:4px 0}button{background:#38e1c4;font-weight:700;width:100%}li{padding:6px 0}</style></head><body><h1>Expense Splitter</h1><input id="w" placeholder="Who paid"><input id="a" type="number" placeholder="Amount"><button onclick="add()">Add expense</button><ul id="l"></ul><h3 id="s"></h3><script>let e=[];function add(){if(!w.value||!a.value)return;e.push({w:w.value,a:+a.value});w.value=a.value="";r()}function r(){l.innerHTML=e.map(x=>`<li>${x.w} paid $${x.a.toFixed(2)}</li>`).join("");const p=[...new Set(e.map(x=>x.w))];const tot=e.reduce((s,x)=>s+x.a,0);s.textContent=p.length?`Each owes $${(tot/p.length).toFixed(2)} of $${tot.toFixed(2)}`:""}</script></body></html>', '$9', 61),
('Recipe Box', 'Save recipes with ingredients and search.', 'Lifestyle', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recipes</title><style>body{font-family:Georgia,serif;background:#fbf6ee;color:#2b1d12;padding:24px;margin:0}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.c{background:#fff;border-radius:14px;padding:14px;box-shadow:0 2px 8px #0001}input,textarea,button{width:100%;padding:10px;margin:4px 0;border-radius:8px;border:1px solid #ddd;box-sizing:border-box}button{background:#c2551b;color:#fff;border:0}</style></head><body><h1>Recipe Box</h1><input id="q" placeholder="Search" oninput="r()"><details><summary>Add recipe</summary><input id="t" placeholder="Title"><textarea id="i" placeholder="Ingredients"></textarea><button onclick="add()">Save</button></details><div class="g" id="g"></div><script>let R=JSON.parse(localStorage.r||"[]");function add(){if(!t.value)return;R.unshift({t:t.value,i:i.value});localStorage.r=JSON.stringify(R);t.value=i.value="";r()}function r(){g.innerHTML=R.filter(x=>x.t.toLowerCase().includes(q.value.toLowerCase())).map(x=>`<div class="c"><h3>${x.t}</h3><p>${x.i.replace(/\n/g,"<br>")}</p></div>`).join("")}r()</script></body></html>', 'Free', 47);
