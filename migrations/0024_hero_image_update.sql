-- Migration 0024: Update homepage hero background image to new architectural luxury image
UPDATE site_settings
SET value = '/assets/images/purecrest_hero_architecture_1796207423964.jpg',
    updated_at = CURRENT_TIMESTAMP
WHERE key = 'hero_bg_image'
  AND (value = '/assets/images/hero_purecrest_hospitality_1795928124148.jpg' OR value = '' OR value IS NULL);

INSERT OR IGNORE INTO site_settings (key, value)
VALUES ('hero_bg_image', '/assets/images/purecrest_hero_architecture_1796207423964.jpg');
