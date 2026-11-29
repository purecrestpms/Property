-- Migration 0020: Replace homepage hero background image, remove "real estate" from hero advisory copy,
-- and register the new hero image in media_uploads so it appears in Dashboard Media Library.

UPDATE site_settings
SET value = '/assets/images/hero_purecrest_hospitality_1795928124148.jpg',
    updated_at = CURRENT_TIMESTAMP
WHERE key = 'hero_bg_image';

INSERT OR IGNORE INTO site_settings (key, value)
VALUES ('hero_bg_image', '/assets/images/hero_purecrest_hospitality_1795928124148.jpg');

UPDATE site_settings
SET value = REPLACE(value, 'real estate advisory', 'advisory'),
    updated_at = CURRENT_TIMESTAMP
WHERE key = 'hero_subtitle' AND value LIKE '%real estate advisory%';

INSERT OR IGNORE INTO site_settings (key, value)
VALUES ('hero_subtitle', 'Purecrest delivers premier hotel & short-let management, property sales, leasing, and advisory across Nigeria — helping property owners maximize returns and guests enjoy exceptional stays.');

INSERT INTO media_uploads (uploader_type, property_id, file_name, file_type, mime_type, file_url, file_size)
SELECT 'admin', NULL, 'hero_purecrest_hospitality_1795928124148.jpg', 'image', 'image/jpeg', '/assets/images/hero_purecrest_hospitality_1795928124148.jpg', 871000
WHERE NOT EXISTS (
  SELECT 1 FROM media_uploads WHERE file_url = '/assets/images/hero_purecrest_hospitality_1795928124148.jpg'
);
