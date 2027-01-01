-- Run ONLY on an isolated authorized Neon preview branch. Do not run against production.
CREATE TABLE IF NOT EXISTS builder88_trial_attempts (
  trial_id text PRIMARY KEY,
  claimed_at timestamptz NOT NULL DEFAULT now()
);
-- Use a scoped connection role with INSERT, SELECT only. No DELETE or UPDATE.
