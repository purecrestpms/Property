-- Migration 0022: Update Richgate Apartments Enugu starting nightly rate to ₦60,000
-- Updates the property base nightly price and any rooms priced below ₦60,000 so rates start at ₦60,000/night.

UPDATE properties
SET
  price = 60000,
  price_per_night = 60000,
  updated_at = CURRENT_TIMESTAMP
WHERE listing_id = 'richgate-apartments-enugu'
   OR listing_id = 'PC-ENUGU-01'
   OR LOWER(title) LIKE '%richgate%';

UPDATE property_rooms
SET price_per_night = 60000
WHERE property_id IN (
  SELECT id FROM properties
  WHERE listing_id = 'richgate-apartments-enugu'
     OR listing_id = 'PC-ENUGU-01'
     OR LOWER(title) LIKE '%richgate%'
)
  AND price_per_night < 60000;
