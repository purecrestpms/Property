-- Migration 0026: Remove demo/seeded agents from agents directory
UPDATE properties
SET agent_id = NULL
WHERE agent_id IN (
  SELECT id FROM agents
  WHERE LOWER(COALESCE(email, '')) IN ('amara@purecrest.ng', 'emeka@purecrest.ng', 'fatima@purecrest.ng')
     OR user_id IS NULL
);

UPDATE inquiries
SET assigned_agent_id = NULL
WHERE assigned_agent_id IN (
  SELECT id FROM agents
  WHERE LOWER(COALESCE(email, '')) IN ('amara@purecrest.ng', 'emeka@purecrest.ng', 'fatima@purecrest.ng')
     OR user_id IS NULL
);

DELETE FROM agents
WHERE LOWER(COALESCE(email, '')) IN ('amara@purecrest.ng', 'emeka@purecrest.ng', 'fatima@purecrest.ng')
   OR user_id IS NULL;

-- Also clear any dangling agent_id references on seeded properties
UPDATE properties
SET agent_id = NULL
WHERE agent_id IS NOT NULL
  AND agent_id NOT IN (SELECT id FROM agents);
