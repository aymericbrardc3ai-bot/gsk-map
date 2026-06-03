-- Holds the four new stakeholder fields that live outside the original
-- Supabase `stakeholders` table. Keyed by the Supabase stakeholder id.
-- Stance is stored only once a user sets it explicitly; until then the
-- client derives it from the Supabase `sentiment` column.
CREATE TABLE IF NOT EXISTS stakeholder_extras (
  stakeholder_id INTEGER PRIMARY KEY,
  stance         TEXT,
  influence      TEXT,
  c3_owner       TEXT,
  next_action    TEXT,
  updated_at     TIMESTAMP DEFAULT NOW()
);
