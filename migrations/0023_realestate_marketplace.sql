-- Migration 0023: PureCrest Real Estate Listing Marketplace, Subscriptions & Moderation

CREATE TABLE IF NOT EXISTS marketplace_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  target_role TEXT DEFAULT 'all',
  price_ngn REAL DEFAULT 0,
  price_usd REAL DEFAULT 0,
  duration_days INTEGER DEFAULT 30,
  max_listings INTEGER DEFAULT 3,
  featured_credits INTEGER DEFAULT 0,
  is_featured_tier INTEGER DEFAULT 0,
  description TEXT DEFAULT '',
  features_json TEXT DEFAULT '[]',
  is_active INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  plan_id INTEGER,
  plan_slug TEXT NOT NULL,
  property_id INTEGER,
  listing_id TEXT DEFAULT '',
  status TEXT DEFAULT 'pending',
  payment_reference TEXT DEFAULT '',
  amount_paid REAL DEFAULT 0,
  currency TEXT DEFAULT 'NGN',
  notes TEXT DEFAULT '',
  starts_at DATETIME,
  expires_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_subs_user ON user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subs_status ON user_subscriptions(status);

INSERT OR IGNORE INTO marketplace_plans
  (slug, name, target_role, price_ngn, price_usd, duration_days, max_listings, featured_credits, is_featured_tier, description, features_json, is_active, sort_order)
VALUES
  (
    'free-listing',
    'Free Standard Listing',
    'all',
    0,
    0,
    30,
    3,
    0,
    0,
    'Publish property listings for sale, rent, or shortlet after PureCrest verification.',
    '["Up to 3 active listings","Standard marketplace search placement","Direct WhatsApp & enquiry inbox","PureCrest admin verification review"]',
    1,
    1
  ),
  (
    'featured-boost',
    'Featured Property Boost',
    'all',
    15000,
    15,
    14,
    3,
    1,
    1,
    'Promote an approved property to the Featured section on PureCrest Properties and Homepage.',
    '["14-day Featured badge & priority placement","Homepage & /properties Featured spotlight","Verified listing review fast-track","Lead tracking in owner/agent dashboard"]',
    1,
    2
  ),
  (
    'pro-agent',
    'Pro Agent Monthly',
    'agent',
    25000,
    25,
    30,
    25,
    3,
    1,
    'Designed for active real estate agents and property managers scaling across Nigeria & abroad.',
    '["Up to 25 active listings","3 Featured listing credits per month","Verified Agent public profile page","Priority enquiry routing & analytics"]',
    1,
    3
  ),
  (
    'developer-showcase',
    'Developer & Agency Showcase',
    'developer',
    75000,
    75,
    30,
    200,
    10,
    1,
    'Built for property developers, estates, and brokerages marketing multi-unit portfolios.',
    '["Up to 200 active listings","10 Featured listing credits per month","Dedicated Developer showcase profile","Nigeria & International multi-currency listings"]',
    1,
    4
  );

-- Activate /properties marketplace route and update brand subtitle positioning
INSERT INTO site_settings (key, value) VALUES ('nav_show_properties', '1')
  ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = CURRENT_TIMESTAMP;

INSERT INTO site_settings (key, value) VALUES ('logo_subtitle', 'Hospitality · Property · Real Estate')
  ON CONFLICT(key) DO UPDATE SET value = 'Hospitality · Property · Real Estate', updated_at = CURRENT_TIMESTAMP;
