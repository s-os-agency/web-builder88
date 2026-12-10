ALTER TABLE public.templates ADD COLUMN IF NOT EXISTS price_fils integer CHECK (price_fils IS NULL OR price_fils >= 200), ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'AED';
ALTER TABLE public.templates ALTER COLUMN author_name SET DEFAULT 'Builder88 Team';
CREATE TABLE IF NOT EXISTS public.template_sources (template_id uuid PRIMARY KEY REFERENCES public.templates(id) ON DELETE CASCADE, html text NOT NULL);
CREATE TABLE IF NOT EXISTS public.template_purchases (intent_id text PRIMARY KEY, template_id uuid NOT NULL REFERENCES public.templates(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.template_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.template_purchases ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.template_sources, public.template_purchases TO service_role;