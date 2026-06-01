-- Stakeholder map: a self-referencing org tree of people and their stance toward C3.ai.
CREATE TABLE stakeholders (
  id        SERIAL PRIMARY KEY,
  name      TEXT NOT NULL,
  title     TEXT NOT NULL DEFAULT '',
  dept      TEXT NOT NULL DEFAULT 'Technology',
  sentiment TEXT NOT NULL DEFAULT 'neutral',
  budget    BOOLEAN NOT NULL DEFAULT FALSE,
  decision  BOOLEAN NOT NULL DEFAULT FALSE,
  parent_id INTEGER REFERENCES stakeholders(id) ON DELETE CASCADE
);

CREATE INDEX stakeholders_parent_id_idx ON stakeholders(parent_id);

-- Seed an initial GSK x C3.ai org chart so the map is populated on first load.
INSERT INTO stakeholders (id, name, title, dept, sentiment, budget, decision, parent_id) VALUES
  (1,  'Emma Walmsley',     'Chief Executive Officer',              'Executive',                 'neutral',  TRUE,  TRUE,  NULL),
  (2,  'Tony Wood',         'Chief Scientific Officer',             'R&D',                       'positive', TRUE,  TRUE,  1),
  (3,  'Regis Simard',      'President, Global Supply Chain',       'Supply Chain',              'neutral',  TRUE,  TRUE,  1),
  (4,  'Shobie Ramakrishnan','Chief Digital & Technology Officer',  'Technology',                'positive', TRUE,  TRUE,  1),
  (5,  'Luke Miels',        'Chief Commercial Officer',             'Executive',                 'negative', TRUE,  TRUE,  1),
  (6,  'David Redfern',     'Head of Data & AI Platforms',          'Technology',                'positive', TRUE,  FALSE, 4),
  (7,  'Priya Sharma',      'Director, Enterprise Architecture',    'Technology',                'neutral',  FALSE, TRUE,  4),
  (8,  'Marcus Klein',      'Lead AI Engineer',                     'Technology',                'positive', FALSE, FALSE, 6),
  (9,  'Anita Bose',        'VP, Drug Discovery',                   'R&D',                       'positive', TRUE,  FALSE, 2),
  (10, 'James Okafor',      'Head of Manufacturing Analytics',      'Primary & Small Molecules', 'neutral',  FALSE, TRUE,  3),
  (11, 'Sofia Rossi',      'Procurement Lead',                     'Supply Chain',              'negative', TRUE,  FALSE, 3),
  (12, 'Daniel Pickford',   'Principal Data Scientist',             'R&D',                       'neutral',  FALSE, FALSE, 9);

-- Keep the SERIAL sequence ahead of the explicitly-seeded ids.
SELECT setval(pg_get_serial_sequence('stakeholders', 'id'), (SELECT MAX(id) FROM stakeholders));
