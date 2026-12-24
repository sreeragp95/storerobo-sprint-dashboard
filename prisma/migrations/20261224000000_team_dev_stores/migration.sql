-- Team development stores that never made a test charge, so they aren't excluded automatically.
-- Confirmed by the team on 2026-12-24. Flags are recomputed on the next sync.
INSERT INTO "ExcludedStore" ("ruleType", "value", "note") VALUES
  ('domain_exact', 'akhil-shop-new.myshopify.com', 'Team dev store'),
  ('domain_exact', 'devstore-2794809.myshopify.com', 'Team dev store'),
  ('domain_exact', 'sf-dev-qa.myshopify.com', 'Team dev store'),
  ('domain_exact', 'qa-store-2-mfznkw2y.myshopify.com', 'Team dev store'),
  ('domain_exact', 'sr-reviewbannerexport.myshopify.com', 'Team dev store'),
  ('domain_exact', 'testtoffee.myshopify.com', 'Team dev store')
ON CONFLICT ("ruleType", "value") DO NOTHING;
