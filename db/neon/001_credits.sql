-- Builder88 credits, verified Ziina/PayPal payments, invitation cards & gift cards on Neon Postgres.
-- Pure standard PostgreSQL — no Supabase roles, extensions or PostgREST required.
-- Applied automatically (and idempotently) by src/lib/neon-db.server.ts under a Postgres advisory lock.
-- Money is only granted by atomic SQL functions inside Postgres; never from browser-supplied amounts.

CREATE TABLE IF NOT EXISTS public.b88_credit_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text UNIQUE,
  user_id uuid UNIQUE,
  credits integer NOT NULL DEFAULT 0 CHECK (credits >= 0),
  invitation_code text NOT NULL UNIQUE,
  bound_inviter_code text,
  bound_at timestamptz,
  referral_reward_claimed boolean NOT NULL DEFAULT false,
  ip_hash text,
  starter_granted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.b88_credit_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES public.b88_credit_wallets(id) ON DELETE CASCADE,
  pack_id text NOT NULL,
  pack_name text NOT NULL,
  kind text NOT NULL DEFAULT 'topup' CHECK (kind IN ('topup','gift')),
  provider text NOT NULL CHECK (provider IN ('ziina','paypal')),
  currency text NOT NULL CHECK (currency IN ('AED','USD')),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  credits integer NOT NULL CHECK (credits > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','expired','cancelled')),
  provider_ref text,
  provider_capture_id text UNIQUE,
  gift_card_id uuid,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS b88_credit_orders_ref_idx ON public.b88_credit_orders (provider, provider_ref);

CREATE TABLE IF NOT EXISTS public.b88_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES public.b88_credit_wallets(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  reason text NOT NULL,
  ref text,
  balance_after integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS b88_credit_ledger_ref_uniq ON public.b88_credit_ledger (wallet_id, ref) WHERE ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.b88_gift_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  credits integer NOT NULL CHECK (credits > 0),
  label text NOT NULL DEFAULT 'Builder88 Invitation Gift',
  source_order_id uuid UNIQUE REFERENCES public.b88_credit_orders(id) ON DELETE SET NULL,
  max_claims integer NOT NULL DEFAULT 1 CHECK (max_claims >= 1),
  claim_count integer NOT NULL DEFAULT 0 CHECK (claim_count >= 0),
  created_by uuid,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS b88_gift_cards_order_idx ON public.b88_gift_cards (source_order_id);

CREATE TABLE IF NOT EXISTS public.b88_gift_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id uuid NOT NULL REFERENCES public.b88_gift_cards(id) ON DELETE CASCADE,
  wallet_id uuid NOT NULL REFERENCES public.b88_credit_wallets(id) ON DELETE CASCADE,
  credits integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (card_id, wallet_id)
);

CREATE TABLE IF NOT EXISTS public.b88_rate_buckets (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0
);

-- Atomic credit grant / deduction. Positive or negative p_delta; idempotent by (wallet_id, p_ref).
CREATE OR REPLACE FUNCTION public.b88_grant_credits(p_wallet uuid, p_delta integer, p_reason text, p_ref text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance integer;
BEGIN
  IF p_delta = 0 THEN
    SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = p_wallet FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('applied', false, 'error', 'wallet_not_found'); END IF;
    RETURN jsonb_build_object('applied', false, 'balance', v_balance);
  END IF;

  PERFORM 1 FROM public.b88_credit_wallets WHERE id = p_wallet FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('applied', false, 'error', 'wallet_not_found'); END IF;

  IF p_ref IS NOT NULL AND EXISTS (SELECT 1 FROM public.b88_credit_ledger WHERE wallet_id = p_wallet AND ref = p_ref) THEN
    SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = p_wallet;
    RETURN jsonb_build_object('applied', false, 'duplicate_ref', true, 'balance', v_balance);
  END IF;

  UPDATE public.b88_credit_wallets SET credits = credits + p_delta
  WHERE id = p_wallet AND credits + p_delta >= 0
  RETURNING credits INTO v_balance;

  IF v_balance IS NULL THEN
    SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = p_wallet;
    RETURN jsonb_build_object('applied', false, 'insufficient', true, 'balance', v_balance);
  END IF;

  INSERT INTO public.b88_credit_ledger (wallet_id, delta, reason, ref, balance_after)
  VALUES (p_wallet, p_delta, p_reason, p_ref, v_balance);
  RETURN jsonb_build_object('applied', true, 'balance', v_balance);
END $$;

CREATE OR REPLACE FUNCTION public.b88_spend_credits(p_wallet uuid, p_amount integer, p_reason text, p_ref text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_amount <= 0 THEN RETURN jsonb_build_object('applied', false, 'error', 'invalid_amount'); END IF;
  RETURN public.b88_grant_credits(p_wallet, -p_amount, p_reason, p_ref);
END $$;

CREATE OR REPLACE FUNCTION public.b88_refund_credits(p_wallet uuid, p_amount integer, p_reason text, p_ref text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_amount <= 0 THEN RETURN jsonb_build_object('applied', false, 'error', 'invalid_amount'); END IF;
  RETURN public.b88_grant_credits(p_wallet, p_amount, p_reason, p_ref);
END $$;

CREATE OR REPLACE FUNCTION public.b88_bind_inviter(p_code text, p_wallet uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_code text := upper(trim(p_code));
  v_inviter public.b88_credit_wallets%ROWTYPE;
  v_bound timestamptz;
  v_existing text;
BEGIN
  SELECT bound_inviter_code INTO v_existing FROM public.b88_credit_wallets WHERE id = p_wallet FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'Wallet not found.'); END IF;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_bound', 'inviter_code', v_existing);
  END IF;
  SELECT * INTO v_inviter FROM public.b88_credit_wallets WHERE invitation_code = v_code;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'Invitation code not found.'); END IF;
  IF v_inviter.id = p_wallet THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You cannot accept your own invitation card.');
  END IF;
  UPDATE public.b88_credit_wallets SET bound_inviter_code = v_code, bound_at = now() WHERE id = p_wallet RETURNING bound_at INTO v_bound;
  RETURN jsonb_build_object('ok', true, 'inviter_code', v_code, 'expires_at', v_bound + interval '24 hours', 'reward_credits', 300);
END $$;

CREATE OR REPLACE FUNCTION public._b88_new_card_code()
RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw bytea := decode(md5(gen_random_uuid()::text || clock_timestamp()::text), 'hex');
  c1 text := '';
  c2 text := '';
  i integer;
BEGIN
  FOR i IN 0..3 LOOP
    c1 := c1 || substr(alphabet, (get_byte(raw, i) % 32) + 1, 1);
    c2 := c2 || substr(alphabet, (get_byte(raw, i + 4) % 32) + 1, 1);
  END LOOP;
  RETURN 'GIFT-' || c1 || '-' || c2;
END $$;

CREATE OR REPLACE FUNCTION public.b88_fulfill_credit_order(p_order_id uuid, p_capture_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o public.b88_credit_orders%ROWTYPE;
  w public.b88_credit_wallets%ROWTYPE;
  inviter_id uuid;
  grant_res jsonb;
  v_gift_code text;
  v_bonus integer := 0;
  v_balance integer;
  attempt integer := 0;
BEGIN
  SELECT * INTO o FROM public.b88_credit_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'order_not_found'); END IF;

  IF o.status = 'paid' THEN
    SELECT code INTO v_gift_code FROM public.b88_gift_cards WHERE id = o.gift_card_id;
    SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = o.wallet_id;
    RETURN jsonb_build_object('ok', true, 'already', true, 'order_id', o.id, 'kind', o.kind, 'credits', o.credits, 'balance', v_balance, 'gift_code', v_gift_code, 'gift_card_id', o.gift_card_id);
  END IF;

  UPDATE public.b88_credit_orders
  SET status = 'paid', paid_at = now(), provider_capture_id = COALESCE(p_capture_id, provider_ref)
  WHERE id = o.id;

  IF o.kind = 'topup' THEN
    grant_res := public.b88_grant_credits(o.wallet_id, o.credits, 'Credit pack: ' || o.pack_name, 'order:' || o.id::text);
    v_balance := (grant_res->>'balance')::integer;
  ELSE
    LOOP
      attempt := attempt + 1;
      v_gift_code := public._b88_new_card_code();
      BEGIN
        INSERT INTO public.b88_gift_cards (code, credits, label, source_order_id, max_claims, expires_at)
        VALUES (v_gift_code, o.credits, o.pack_name, o.id, 1, now() + interval '365 days')
        RETURNING id INTO o.gift_card_id;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF attempt > 10 THEN RAISE; END IF;
      END;
    END LOOP;
    UPDATE public.b88_credit_orders SET gift_card_id = o.gift_card_id WHERE id = o.id;
    SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = o.wallet_id;
  END IF;

  -- Referral invitation reward (Kimi market model): only on friend's FIRST paid order,
  -- within 24h of binding, first inviter only, never self-referred, once per friend.
  SELECT * INTO w FROM public.b88_credit_wallets WHERE id = o.wallet_id FOR UPDATE;
  IF w.bound_inviter_code IS NOT NULL AND w.referral_reward_claimed = false
     AND w.bound_at > now() - interval '24 hours'
     AND NOT EXISTS (SELECT 1 FROM public.b88_credit_orders WHERE wallet_id = w.id AND status = 'paid' AND id <> o.id) THEN
    SELECT id INTO inviter_id FROM public.b88_credit_wallets WHERE invitation_code = w.bound_inviter_code AND id <> w.id;
    IF inviter_id IS NOT NULL THEN
      -- Lock both wallets in deterministic order to avoid deadlocks.
      PERFORM id FROM public.b88_credit_wallets WHERE id IN (w.id, inviter_id) ORDER BY id FOR UPDATE;
      PERFORM public.b88_grant_credits(w.id, 300, 'Invitation reward (friend bonus)', 'ref-friend:' || o.id::text);
      PERFORM public.b88_grant_credits(inviter_id, 300, 'Invitation reward (inviter bonus)', 'ref-inviter:' || o.id::text);
      UPDATE public.b88_credit_wallets SET referral_reward_claimed = true WHERE id = w.id;
      SELECT credits INTO v_balance FROM public.b88_credit_wallets WHERE id = o.wallet_id;
      v_bonus := 300;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'already', false, 'order_id', o.id, 'kind', o.kind, 'credits', o.credits, 'bonus_credits', v_bonus, 'balance', v_balance, 'gift_code', v_gift_code, 'gift_card_id', o.gift_card_id);
END $$;

CREATE OR REPLACE FUNCTION public.b88_claim_gift_card(p_code text, p_wallet uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.b88_gift_cards%ROWTYPE;
  grant_res jsonb;
BEGIN
  SELECT * INTO c FROM public.b88_gift_cards WHERE code = upper(trim(p_code)) FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'That card or invitation code was not found.'); END IF;
  IF c.active = false OR (c.expires_at IS NOT NULL AND c.expires_at < now()) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This card has expired or been deactivated.');
  END IF;
  IF EXISTS (SELECT 1 FROM public.b88_gift_claims WHERE card_id = c.id AND wallet_id = p_wallet) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'You already redeemed this card on this account.');
  END IF;
  IF c.claim_count >= c.max_claims THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This card has already been claimed.');
  END IF;

  UPDATE public.b88_gift_cards SET claim_count = claim_count + 1 WHERE id = c.id;
  INSERT INTO public.b88_gift_claims (card_id, wallet_id, credits) VALUES (c.id, p_wallet, c.credits);
  grant_res := public.b88_grant_credits(p_wallet, c.credits, 'Gift card ' || c.code, 'gift:' || c.id::text || ':' || p_wallet::text);
  RETURN jsonb_build_object('ok', true, 'credits', c.credits, 'label', c.label, 'balance', (grant_res->>'balance')::integer);
END $$;

CREATE OR REPLACE FUNCTION public.b88_mint_gift_cards(p_credits integer, p_count integer, p_label text DEFAULT 'Builder88 Invitation Gift', p_created_by uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  out_cards jsonb := '[]'::jsonb;
  new_id uuid;
  new_code text;
  i integer;
  attempt integer;
BEGIN
  IF p_credits < 50 OR p_credits > 100000 THEN RAISE EXCEPTION 'Invalid credit amount'; END IF;
  IF p_count < 1 OR p_count > 50 THEN RAISE EXCEPTION 'Count must be between 1 and 50'; END IF;
  FOR i IN 1..p_count LOOP
    attempt := 0;
    LOOP
      attempt := attempt + 1;
      new_code := public._b88_new_card_code();
      BEGIN
        INSERT INTO public.b88_gift_cards (code, credits, label, created_by)
        VALUES (new_code, p_credits, left(COALESCE(p_label, 'Builder88 Invitation Gift'), 120), p_created_by)
        RETURNING id INTO new_id;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF attempt > 10 THEN RAISE; END IF;
      END;
    END LOOP;
    out_cards := out_cards || jsonb_build_array(jsonb_build_object('id', new_id, 'code', new_code, 'credits', p_credits));
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'cards', out_cards);
END $$;


CREATE OR REPLACE FUNCTION public.b88_check_rate_limit(p_key text, p_window_seconds integer, p_max_hits integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_hits integer;
BEGIN
  INSERT INTO public.b88_rate_buckets (key, window_start, hits)
  VALUES (left(p_key, 200), now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    hits = CASE WHEN public.b88_rate_buckets.window_start < now() - make_interval(secs => p_window_seconds) THEN 1 ELSE public.b88_rate_buckets.hits + 1 END,
    window_start = CASE WHEN public.b88_rate_buckets.window_start < now() - make_interval(secs => p_window_seconds) THEN now() ELSE public.b88_rate_buckets.window_start END
  RETURNING hits INTO v_hits;
  RETURN v_hits <= p_max_hits;
END $$;

ALTER TABLE public.b88_credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b88_credit_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b88_credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b88_gift_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b88_gift_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.b88_rate_buckets ENABLE ROW LEVEL SECURITY;

-- App connects with its own Neon database owner role (bypasses RLS, owns tables & functions).
-- Revoke direct table access and function EXECUTE from PUBLIC so no other DB role can mint or spend credits.
REVOKE ALL ON public.b88_credit_wallets, public.b88_credit_orders, public.b88_credit_ledger, public.b88_gift_cards, public.b88_gift_claims, public.b88_rate_buckets FROM PUBLIC;

DO $$
DECLARE fn text;
BEGIN
  FOR fn IN
    SELECT p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND (p.proname LIKE 'b88_%' OR p.proname LIKE '\_b88\_%')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC;', fn);
  END LOOP;
END $$;
