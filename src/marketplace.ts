import type { Hono } from 'hono'
import { escHtml } from './cms'

export interface MarketplaceDeps {
  layout: (
    title: string,
    content: string,
    extraHead?: string,
    settings?: Record<string, string>,
    seo?: { description?: string; keywords?: string; path?: string }
  ) => string
  adminLayout: (title: string, content: string, activeSection?: string) => string
  notFoundPage: (settings?: Record<string, string>) => string
  getSiteSettings: (db: D1Database) => Promise<Record<string, string>>
  getPublicSectionToggles: (settings?: Record<string, string>) => {
    showProperties: boolean
    showListings: boolean
    showShortlets: boolean
  }
  propertyCard: (prop: any) => string
  adBanner: (ad: any) => string
  hasAdminCookie: (c: any) => boolean
  saveImageToMediaUploads: (
    db: D1Database,
    file: any,
    opts?: { propertyId?: number | null; roomId?: number | null; uploaderType?: string; fallbackName?: string }
  ) => Promise<{ ok: true; mediaId: number; url: string; size: number } | { ok: false; error: string }>
  firstStr: (v: any) => string
  getImages: (prop: any) => string[]
}

export const SUPPORTED_COUNTRIES = [
  'Nigeria',
  'United Kingdom',
  'United States',
  'United Arab Emirates',
  'Ghana',
  'Kenya',
  'South Africa',
  'Canada',
  'Other International',
] as const

export const SUPPORTED_CURRENCIES: Array<{ code: string; symbol: string; label: string }> = [
  { code: 'NGN', symbol: '₦', label: 'NGN (₦)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'AED', symbol: 'AED ', label: 'AED' },
  { code: 'GHS', symbol: 'GH₵', label: 'GHS (GH₵)' },
  { code: 'KES', symbol: 'KSh ', label: 'KES' },
  { code: 'ZAR', symbol: 'R', label: 'ZAR (R)' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)' },
]

export const PROPERTY_TYPES = [
  'Apartment',
  'Duplex',
  'Detached House',
  'Semi-Detached',
  'Terrace',
  'Penthouse',
  'Studio',
  'Villa',
  'Bungalow',
  'Serviced Apartment',
  'Land',
  'Commercial',
  'Office Space',
  'Warehouse',
]

export const NIGERIA_LOCATIONS = [
  { group: 'Major Nigerian Cities', items: ['Lagos', 'Abuja', 'Port Harcourt', 'Enugu', 'Ibadan', 'Kano', 'Asaba', 'Owerri', 'Uyo', 'Abeokuta'] },
  { group: 'Lagos Neighbourhoods', items: ['Victoria Island', 'Ikoyi', 'Banana Island', 'Lekki', 'Lekki Phase 1', 'Oniru', 'Ajah', 'Sangotedo', 'Ikeja', 'Yaba', 'Surulere', 'Maryland', 'Gbagada', 'Magodo'] },
  { group: 'Abuja (FCT) Neighbourhoods', items: ['Maitama', 'Wuse 2', 'Asokoro', 'Jabi', 'Guzape', 'Katampe', 'Garki', 'Utako', 'Gwarinpa', 'Apo', 'Lugbe', 'Lokogoma', 'Life Camp'] },
  { group: 'Port Harcourt & Enugu', items: ['New GRA', 'Old GRA', 'Woji', 'Peter Odili', 'Trans Amadi', 'Thinkers Corner', 'Independence Layout', 'New Haven', 'GRA Enugu'] },
]

export const INTERNATIONAL_CITIES = [
  'London',
  'Manchester',
  'Dubai',
  'Abu Dhabi',
  'New York',
  'Houston',
  'Atlanta',
  'Toronto',
  'Accra',
  'Nairobi',
  'Johannesburg',
  'Cape Town',
]

export function formatMultiPrice(
  price: number,
  period: string = 'outright',
  category: string = 'buy',
  currency: string = 'NGN'
): string {
  const num = Number(price || 0)
  const cur = (currency || 'NGN').toUpperCase()
  const locale = cur === 'NGN' ? 'en-NG' : cur === 'GBP' ? 'en-GB' : 'en-US'
  let formatted = ''
  try {
    formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(num)
  } catch {
    const match = SUPPORTED_CURRENCIES.find((c) => c.code === cur)
    const sym = match ? match.symbol : `${cur} `
    formatted = `${sym}${Math.round(num).toLocaleString('en-US')}`
  }
  if (category === 'short-let' || period === 'night') return `${formatted}/night`
  if (period === 'year') return `${formatted}/year`
  if (period === 'month') return `${formatted}/month`
  if (period === 'sqm') return `${formatted}/sqm`
  return formatted
}

export function safeHref(raw: unknown, fallback: string = '#'): string {
  const s = String(raw || '').trim()
  if (!s) return fallback
  if (s.startsWith('/') && !s.startsWith('//')) return s
  if (/^https?:\/\//i.test(s)) return s
  return fallback
}

// ============================================================
// RUNTIME EPHEMERAL SECRET + CRYPTO (Web Crypto API)
// ============================================================
let ephemeralSecretHex: string | null = null

function getSessionSecret(c: any): string {
  const envVal = c?.env?.SESSION_SECRET || (typeof process !== 'undefined' ? process.env?.SESSION_SECRET : '') || ''
  if (envVal && String(envVal).length >= 16) return String(envVal)
  if (!ephemeralSecretHex) {
    const arr = new Uint8Array(32)
    crypto.getRandomValues(arr)
    ephemeralSecretHex = Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return ephemeralSecretHex
}

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0')
  }
  return out
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim()
  const out = new Uint8Array(Math.floor(clean.length / 2))
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0
  }
  return out
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  )
  return `pbkdf2$100000$${toHex(salt)}$${toHex(bits)}`
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !password) return false
  const parts = storedHash.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
  const iterations = parseInt(parts[1], 10)
  if (!iterations || iterations < 10000) return false
  const salt = fromHex(parts[2])
  const expectedHex = parts[3]
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    256
  )
  return timingSafeEqualStr(toHex(bits), expectedHex)
}

async function signPayload(payloadB64: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64))
  return toHex(sig)
}

export interface PortalSessionPayload {
  uid: number
  email: string
  role: string
  exp: number
}

export async function createPortalSessionCookie(c: any, user: { id: number; email: string; account_type?: string; role?: string }): Promise<void> {
  const payload: PortalSessionPayload = {
    uid: Number(user.id),
    email: String(user.email),
    role: String(user.account_type || user.role || 'owner'),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  }
  const payloadB64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
  const sig = await signPayload(payloadB64, getSessionSecret(c))
  const token = `${payloadB64}.${sig}`
  const isHttps = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https'
  const attrs = isHttps
    ? 'Path=/; Max-Age=604800; HttpOnly; SameSite=None; Secure; Partitioned'
    : 'Path=/; Max-Age=604800; HttpOnly; SameSite=Lax'
  c.header('Set-Cookie', `pc_user_session=${token}; ${attrs}`, { append: true })
}

export function clearPortalSessionCookie(c: any): void {
  const isHttps = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https'
  const attrs = isHttps
    ? 'Path=/; Max-Age=0; HttpOnly; SameSite=None; Secure; Partitioned'
    : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax'
  c.header('Set-Cookie', `pc_user_session=; ${attrs}`, { append: true })
}

function readCookieValue(cookieHeader: string, name: string): string {
  const pairs = cookieHeader.split(';')
  for (const p of pairs) {
    const idx = p.indexOf('=')
    if (idx < 0) continue
    if (p.slice(0, idx).trim() === name) {
      return p.slice(idx + 1).trim()
    }
  }
  return ''
}

export async function getPortalSessionUser(c: any): Promise<any | null> {
  const cookieHeader = c.req.header('cookie') || ''
  const raw = readCookieValue(cookieHeader, 'pc_user_session')
  if (!raw) return null
  const dotIdx = raw.indexOf('.')
  if (dotIdx <= 0) return null
  const payloadB64 = raw.slice(0, dotIdx)
  const sigHex = raw.slice(dotIdx + 1)
  try {
    const expectedSig = await signPayload(payloadB64, getSessionSecret(c))
    if (!timingSafeEqualStr(sigHex, expectedSig)) return null
    const jsonStr = decodeURIComponent(escape(atob(payloadB64)))
    const payload = JSON.parse(jsonStr) as PortalSessionPayload
    if (!payload?.uid || !payload?.exp || payload.exp < Date.now()) return null
    const db = c.env.DB
    const user = await db
      .prepare(`SELECT * FROM users WHERE id = ?`)
      .bind(payload.uid)
      .first()
    if (!user || (user as any).status === 'suspended') return null
    return user
  } catch {
    return null
  }
}

export function verifySameOrigin(c: any): boolean {
  const origin = c.req.header('origin')
  const host = c.req.header('host')
  if (!origin) return true
  if (!host) return true
  try {
    const oHost = new URL(origin).host
    return oHost === host
  } catch {
    return false
  }
}

// ============================================================
// IDEMPOTENT SCHEMA BOOTSTRAP (works cleanly in local SQLite & D1)
// ============================================================
let schemaInitialized = false

export async function ensureMarketplaceSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS marketplace_plans (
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
        )`
      )
      .run()

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS user_subscriptions (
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
        )`
      )
      .run()

    const addCols = async (table: string, cols: Array<[string, string]>) => {
      const info = await db.prepare(`PRAGMA table_info(${table})`).all()
      const existing = new Set(((info.results || []) as any[]).map((r) => String(r.name)))
      for (const [colName, colDef] of cols) {
        if (!existing.has(colName)) {
          await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef}`).run().catch(() => {})
        }
      }
    }

    await addCols('users', [
      ['company_name', "TEXT DEFAULT ''"],
      ['account_type', "TEXT DEFAULT 'owner'"],
      ['whatsapp', "TEXT DEFAULT ''"],
      ['city', "TEXT DEFAULT ''"],
      ['country', "TEXT DEFAULT 'Nigeria'"],
      ['license_number', "TEXT DEFAULT ''"],
      ['years_experience', 'INTEGER DEFAULT 0'],
      ['specialization', "TEXT DEFAULT 'Residential'"],
      ['agent_id', 'INTEGER'],
      ['plan_slug', "TEXT DEFAULT 'free-listing'"],
      ['subscription_status', "TEXT DEFAULT 'free'"],
      ['subscription_expires_at', 'DATETIME'],
      ['id_doc_type', "TEXT DEFAULT ''"],
      ['id_doc_number', "TEXT DEFAULT ''"],
      ['id_doc_url', "TEXT DEFAULT ''"],
      ['verification_status', "TEXT DEFAULT 'unverified'"],
      ['verification_note', "TEXT DEFAULT ''"],
      ['verification_submitted_at', 'DATETIME'],
    ])

    await addCols('properties', [
      ['country', "TEXT DEFAULT 'Nigeria'"],
      ['currency', "TEXT DEFAULT 'NGN'"],
      ['owner_user_id', 'INTEGER'],
      ['plan_slug', "TEXT DEFAULT 'free-listing'"],
      ['is_promoted', 'INTEGER DEFAULT 0'],
      ['featured_until', 'DATETIME'],
      ['rejection_reason', "TEXT DEFAULT ''"],
      ['approved_at', 'DATETIME'],
    ])

    await addCols('agents', [
      ['user_id', 'INTEGER'],
      ['account_type', "TEXT DEFAULT 'agent'"],
      ['city', "TEXT DEFAULT ''"],
      ['country', "TEXT DEFAULT 'Nigeria'"],
    ])

    // Ensure seeded default plans exist
    const existingPlans = await db.prepare(`SELECT COUNT(*) as c FROM marketplace_plans`).first() as any
    if (!existingPlans || Number(existingPlans.c || 0) === 0) {
      const defaults = [
        [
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
          JSON.stringify([
            'Up to 3 active listings',
            'Standard marketplace search placement',
            'Direct WhatsApp & enquiry inbox',
            'PureCrest admin verification review',
          ]),
          1,
          1,
        ],
        [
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
          JSON.stringify([
            '14-day Featured badge & priority placement',
            'Homepage & /properties Featured spotlight',
            'Verified listing review fast-track',
            'Lead tracking in owner/agent dashboard',
          ]),
          1,
          2,
        ],
        [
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
          JSON.stringify([
            'Up to 25 active listings',
            '3 Featured listing credits per month',
            'Verified Agent public profile page',
            'Priority enquiry routing & analytics',
          ]),
          1,
          3,
        ],
        [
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
          JSON.stringify([
            'Up to 200 active listings',
            '10 Featured listing credits per month',
            'Dedicated Developer showcase profile',
            'Nigeria & International multi-currency listings',
          ]),
          1,
          4,
        ],
      ]
      for (const d of defaults) {
        await db
          .prepare(
            `INSERT OR IGNORE INTO marketplace_plans (slug, name, target_role, price_ngn, price_usd, duration_days, max_listings, featured_credits, is_featured_tier, description, features_json, is_active, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
          )
          .bind(...d)
          .run()
          .catch(() => {})
      }
    }

    // Remove legacy demo agents if present so /agents only displays registered partners
    await db
      .prepare(
        `UPDATE properties SET agent_id = NULL WHERE agent_id IN (SELECT id FROM agents WHERE LOWER(COALESCE(email,'')) IN ('amara@purecrest.ng','emeka@purecrest.ng','fatima@purecrest.ng') OR user_id IS NULL)`
      )
      .run()
      .catch(() => {})
    await db
      .prepare(
        `DELETE FROM agents WHERE LOWER(COALESCE(email,'')) IN ('amara@purecrest.ng','emeka@purecrest.ng','fatima@purecrest.ng') OR user_id IS NULL`
      )
      .run()
      .catch(() => {})

    schemaInitialized = true
  } catch (e) {
    console.error('ensureMarketplaceSchema warning:', e)
  }
}

async function syncUserToAgentProfile(db: D1Database, userId: number): Promise<number | null> {
  const user = (await db.prepare(`SELECT * FROM users WHERE id = ?`).bind(userId).first()) as any
  if (!user) return null
  let agentId = user.agent_id ? Number(user.agent_id) : 0
  const syncedStatus = user.status === 'suspended' ? 'suspended' : user.status === 'inactive' ? 'inactive' : 'active'
  if (agentId) {
    await db
      .prepare(
        `UPDATE agents SET name=?, email=?, phone=?, whatsapp=?, bio=?, agency_name=?, profile_photo=?, license_number=?, years_experience=?, specialization=?, is_verified=?, status=?, account_type=?, city=?, country=?, user_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
      )
      .bind(
        user.name || '',
        user.email || '',
        user.phone || '',
        user.whatsapp || user.phone || '',
        user.bio || '',
        user.company_name || '',
        user.profile_photo || '',
        user.license_number || '',
        Number(user.years_experience || 0),
        user.specialization || 'Residential',
        Number(user.is_verified || 0),
        syncedStatus,
        user.account_type || 'owner',
        user.city || '',
        user.country || 'Nigeria',
        user.id,
        agentId
      )
      .run()
      .catch(() => {})
    return agentId
  }

  const byEmail = (await db.prepare(`SELECT id FROM agents WHERE email = ?`).bind(user.email).first()) as any
  if (byEmail?.id) {
    agentId = Number(byEmail.id)
    await db
      .prepare(
        `UPDATE agents SET name=?, phone=?, whatsapp=?, bio=?, agency_name=?, profile_photo=?, license_number=?, years_experience=?, specialization=?, is_verified=?, status=?, account_type=?, city=?, country=?, user_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
      )
      .bind(
        user.name || '',
        user.phone || '',
        user.whatsapp || user.phone || '',
        user.bio || '',
        user.company_name || '',
        user.profile_photo || '',
        user.license_number || '',
        Number(user.years_experience || 0),
        user.specialization || 'Residential',
        Number(user.is_verified || 0),
        syncedStatus,
        user.account_type || 'owner',
        user.city || '',
        user.country || 'Nigeria',
        user.id,
        agentId
      )
      .run()
      .catch(() => {})
  } else {
    const res = await db
      .prepare(
        `INSERT INTO agents (name, email, phone, whatsapp, bio, agency_name, profile_photo, license_number, years_experience, specialization, status, is_verified, account_type, city, country, user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .bind(
        user.name || 'Property Partner',
        user.email,
        user.phone || '',
        user.whatsapp || user.phone || '',
        user.bio || '',
        user.company_name || '',
        user.profile_photo || '',
        user.license_number || '',
        Number(user.years_experience || 0),
        user.specialization || 'Residential',
        syncedStatus,
        Number(user.is_verified || 0),
        user.account_type || 'owner',
        user.city || '',
        user.country || 'Nigeria',
        user.id
      )
      .run()
    agentId = Number(res.meta.last_row_id || 0)
  }

  if (agentId) {
    await db.prepare(`UPDATE users SET agent_id = ? WHERE id = ?`).bind(agentId, user.id).run().catch(() => {})
  }
  return agentId || null
}

// ============================================================
// /properties REAL ESTATE MARKETPLACE VIEW
// ============================================================
export function renderMarketplacePropertiesPage(
  deps: MarketplaceDeps,
  data: {
    properties: any[]
    featuredProps: any[]
    verifiedProps: any[]
    recentProps: any[]
    total: number
    page: number
    limit: number
    filters: {
      search: string
      category: string
      country: string
      area: string
      type: string
      minPrice: string
      maxPrice: string
      beds: string
      baths: string
      verified: string
      sort: string
    }
    hasActiveFilter: boolean
    sidebarAds: any[]
    settings: Record<string, string>
  }
): string {
  const { properties, featuredProps, verifiedProps, recentProps, total, page, limit, filters, hasActiveFilter, sidebarAds, settings } = data
  const pages = Math.max(1, Math.ceil(total / limit))

  const catLabel = (cat: string) => {
    const map: Record<string, string> = {
      buy: 'For Sale',
      rent: 'For Rent',
      'short-let': 'Short Let',
      land: 'Land',
      commercial: 'Commercial',
    }
    return map[cat] || cat
  }

  const content = `
  <!-- MINIMALISTIC REAL ESTATE MARKETPLACE HERO -->
  <section style="background:#ffffff; border-bottom:1px solid #e6e2d8; padding:56px 0 42px;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-7">
          <p style="font-family:'Plus Jakarta Sans',sans-serif; font-size:0.72rem; font-weight:700; letter-spacing:0.18em; text-transform:uppercase; color:var(--gold-dark); margin-bottom:10px;">
            PureCrest Real Estate Marketplace
          </p>
          <h1 style="font-family:'DM Serif Display',serif; font-size:clamp(2.1rem,4vw,3.35rem); line-height:1.08; color:#141517; margin:0 0 14px; font-weight:400; text-wrap:balance;">
            Verified Properties for Sale, Rent &amp; Land
          </h1>
          <p style="font-family:'Plus Jakarta Sans',sans-serif; font-size:0.96rem; line-height:1.75; color:#4b5563; max-width:600px; margin:0 0 24px;">
            Explore residential homes, apartments, verified land, and commercial spaces across Nigeria and key international destinations — directly from verified owners, agents, and developers.
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <a href="/portal/properties/new" class="btn-primary whitespace-nowrap shrink-0">
              <i class="fas fa-plus-circle text-xs"></i> List Your Property
            </a>
            <a href="/portal/register" class="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded border border-[#d1cdc3] text-[#141517] hover:border-[#141517] transition-colors text-sm font-semibold" style="text-decoration:none;">
              Owner &amp; Agent Sign Up
            </a>
            <a href="/agents" class="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#6b6b66] hover:text-[#141517]" style="text-decoration:none;">
              Browse Verified Agents <i class="fas fa-arrow-right text-[11px]"></i>
            </a>
          </div>
        </div>
        <div class="lg:col-span-5">
          <div class="grid grid-cols-2 gap-3">
            ${[
              { href: '/properties?category=buy', label: 'For Sale', sub: 'Homes & Estates', icon: 'fa-home' },
              { href: '/properties?category=rent', label: 'For Rent', sub: 'Annual & Corporate', icon: 'fa-key' },
              { href: '/properties?category=land', label: 'Land', sub: 'Plots & Estates', icon: 'fa-map-marked-alt' },
              { href: '/properties?category=commercial', label: 'Commercial', sub: 'Offices & Retail', icon: 'fa-building' },
            ].map((item) => `
              <a href="${item.href}" class="block rounded-xl border border-[#e5e2da] bg-[#F9F9F7] p-4 hover:border-[#C9A84C] hover:bg-white transition-all" style="text-decoration:none;">
                <i class="fas ${item.icon} text-[#A8883A] text-sm mb-2 block"></i>
                <p class="font-semibold text-sm text-[#141517] m-0">${item.label}</p>
                <p class="text-xs text-[#6b7280] mt-0.5 m-0">${item.sub}</p>
              </a>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ADVANCED MARKETPLACE SEARCH & FILTERS -->
  <section style="background:#F9F9F7; border-bottom:1px solid #e6e2d8; padding:24px 0;">
    <div class="max-w-7xl mx-auto px-6">
      <form method="GET" action="/properties" class="bg-white rounded-2xl border border-[#e5e2da] p-5 shadow-sm">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3.5">
          <div>
            <label for="mpSearchQ" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Keyword / Street / Estate</label>
            <input id="mpSearchQ" type="text" name="q" value="${escHtml(filters.search)}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="mpCat" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Listing Category</label>
            <select id="mpCat" name="category" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">All Categories</option>
              <option value="buy" ${filters.category === 'buy' ? 'selected' : ''}>For Sale</option>
              <option value="rent" ${filters.category === 'rent' ? 'selected' : ''}>For Rent</option>
              <option value="land" ${filters.category === 'land' ? 'selected' : ''}>Land</option>
              <option value="commercial" ${filters.category === 'commercial' ? 'selected' : ''}>Commercial</option>
            </select>
          </div>
          <div>
            <label for="mpCountry" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Country / Market</label>
            <select id="mpCountry" name="country" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">Nigeria &amp; International</option>
              ${SUPPORTED_COUNTRIES.map((cn) => `<option value="${escHtml(cn)}" ${filters.country === cn ? 'selected' : ''}>${escHtml(cn)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="mpArea" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">City / Neighbourhood</label>
            <select id="mpArea" name="area" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">All Cities &amp; Areas</option>
              ${NIGERIA_LOCATIONS.map(
                (grp) => `<optgroup label="${escHtml(grp.group)}">${grp.items
                  .map((a) => `<option value="${escHtml(a)}" ${filters.area === a ? 'selected' : ''}>${escHtml(a)}</option>`)
                  .join('')}</optgroup>`
              ).join('')}
              <optgroup label="International Cities">
                ${INTERNATIONAL_CITIES.map((c) => `<option value="${escHtml(c)}" ${filters.area === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
              </optgroup>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-end">
          <div>
            <label for="mpType" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Property Type</label>
            <select id="mpType" name="type" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">All Types</option>
              ${PROPERTY_TYPES.map((t) => `<option value="${escHtml(t)}" ${filters.type === t ? 'selected' : ''}>${escHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="mpBeds" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Bedrooms</label>
            <select id="mpBeds" name="beds" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">Any</option>
              ${['1', '2', '3', '4', '5'].map((n) => `<option value="${n}" ${filters.beds === n ? 'selected' : ''}>${n}+ Beds</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="mpBaths" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Bathrooms</label>
            <select id="mpBaths" name="baths" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="">Any</option>
              ${['1', '2', '3', '4', '5'].map((n) => `<option value="${n}" ${filters.baths === n ? 'selected' : ''}>${n}+ Baths</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="mpMinPrice" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Min Price</label>
            <input id="mpMinPrice" type="number" min="0" name="min_price" value="${escHtml(filters.minPrice)}" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="mpMaxPrice" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Max Price</label>
            <input id="mpMaxPrice" type="number" min="0" name="max_price" value="${escHtml(filters.maxPrice)}" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="mpSort" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Sort / Filter</label>
            <select id="mpSort" name="sort" class="w-full px-3 py-2.5 rounded-lg border border-[#dcd8cf] text-sm bg-white focus:outline-none focus:border-[#C9A84C]">
              <option value="featured" ${filters.sort === 'featured' || !filters.sort ? 'selected' : ''}>Featured First</option>
              <option value="newest" ${filters.sort === 'newest' ? 'selected' : ''}>Recently Added</option>
              <option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
              <option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
            </select>
          </div>
          <div class="flex flex-col gap-2">
            <label class="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input type="checkbox" name="verified" value="1" ${filters.verified === '1' ? 'checked' : ''} class="rounded border-gray-300" />
              Verified Only
            </label>
            <button type="submit" class="w-full px-4 py-2.5 rounded-lg text-sm font-bold text-white cursor-pointer" style="background:var(--forest);">
              <i class="fas fa-search mr-1.5 text-xs"></i> Search
            </button>
          </div>
        </div>
      </form>
    </div>
  </section>

  ${!hasActiveFilter && page === 1 ? `
  <!-- CURATED SECTIONS WHEN UNFILTERED -->
  ${featuredProps.length > 0 ? `
  <section style="background:#ffffff; padding:52px 0 36px;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="flex items-end justify-between gap-4 mb-6 flex-wrap">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-1">Promoted &amp; Spotlight</p>
          <h2 style="font-family:'DM Serif Display',serif; font-size:clamp(1.6rem,2.8vw,2.2rem); color:#141517; margin:0;">Featured Properties</h2>
        </div>
        <a href="/properties?sort=featured" class="text-xs font-semibold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">View Featured <i class="fas fa-arrow-right text-[10px]"></i></a>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${featuredProps.slice(0, 6).map(deps.propertyCard).join('')}
      </div>
    </div>
  </section>` : ''}

  ${verifiedProps.length > 0 ? `
  <section style="background:#F9F9F7; padding:48px 0; border-top:1px solid #ebe7df; border-bottom:1px solid #ebe7df;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="flex items-end justify-between gap-4 mb-6 flex-wrap">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-emerald-700 mb-1">Inspected &amp; Approved</p>
          <h2 style="font-family:'DM Serif Display',serif; font-size:clamp(1.6rem,2.8vw,2.2rem); color:#141517; margin:0;">Verified Listings</h2>
        </div>
        <a href="/properties?verified=1" class="text-xs font-semibold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">All Verified Listings <i class="fas fa-arrow-right text-[10px]"></i></a>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${verifiedProps.slice(0, 3).map(deps.propertyCard).join('')}
      </div>
    </div>
  </section>` : ''}

  ${recentProps.length > 0 ? `
  <section style="background:#ffffff; padding:48px 0 12px;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="flex items-end justify-between gap-4 mb-6 flex-wrap">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-1">Fresh On Market</p>
          <h2 style="font-family:'DM Serif Display',serif; font-size:clamp(1.6rem,2.8vw,2.2rem); color:#141517; margin:0;">Recently Added Properties</h2>
        </div>
        <a href="/properties?sort=newest" class="text-xs font-semibold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">Browse Latest <i class="fas fa-arrow-right text-[10px]"></i></a>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${recentProps.slice(0, 3).map(deps.propertyCard).join('')}
      </div>
    </div>
  </section>` : ''}
  ` : ''}

  <!-- FULL FILTERED MARKETPLACE DIRECTORY -->
  <section style="background:#ffffff; padding:48px 0 64px;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="flex items-center justify-between flex-wrap gap-3 mb-7 pb-4 border-b border-gray-100">
        <div>
          <h2 style="font-family:'DM Serif Display',serif; font-size:1.65rem; color:#141517; margin:0;">
            ${hasActiveFilter ? 'Matching Properties' : 'All Active Marketplace Listings'}
          </h2>
          <p class="text-xs text-gray-500 mt-1">
            ${total > 0 ? `Showing <strong>${total}</strong> active ${total === 1 ? 'listing' : 'listings'}` : 'No listings matched your exact criteria'}
            ${filters.category ? ` · ${escHtml(catLabel(filters.category))}` : ''}
            ${filters.country ? ` · ${escHtml(filters.country)}` : ''}
            ${filters.area ? ` · ${escHtml(filters.area)}` : ''}
            ${filters.verified === '1' ? ' · Verified Only' : ''}
          </p>
        </div>
        ${hasActiveFilter ? `<a href="/properties" class="px-3.5 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50" style="text-decoration:none;"><i class="fas fa-times mr-1"></i> Reset Filters</a>` : ''}
      </div>

      <div class="flex flex-col lg:flex-row gap-8">
        <div class="flex-1 min-w-0">
          ${properties.length > 0 ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            ${properties.map(deps.propertyCard).join('')}
          </div>
          ${pages > 1 ? `
          <div class="flex justify-center gap-2 mt-10 flex-wrap">
            ${Array.from({ length: pages }, (_, i) => i + 1)
              .map((p) => {
                const qp = new URLSearchParams()
                if (filters.search) qp.set('q', filters.search)
                if (filters.category) qp.set('category', filters.category)
                if (filters.country) qp.set('country', filters.country)
                if (filters.area) qp.set('area', filters.area)
                if (filters.type) qp.set('type', filters.type)
                if (filters.minPrice) qp.set('min_price', filters.minPrice)
                if (filters.maxPrice) qp.set('max_price', filters.maxPrice)
                if (filters.beds) qp.set('beds', filters.beds)
                if (filters.baths) qp.set('baths', filters.baths)
                if (filters.verified) qp.set('verified', filters.verified)
                if (filters.sort) qp.set('sort', filters.sort)
                qp.set('page', String(p))
                return `<a href="/properties?${qp.toString()}" class="inline-flex items-center justify-center min-w-[40px] h-10 px-3.5 rounded-lg text-sm font-semibold ${
                  p === page ? 'bg-[#051C12] text-white' : 'bg-white text-gray-700 border border-gray-200 hover:border-[#C9A84C]'
                }" style="text-decoration:none;">${p}</a>`
              })
              .join('')}
          </div>` : ''}` : `
          <div class="bg-[#F9F9F7] rounded-2xl p-12 text-center border border-dashed border-gray-300">
            <i class="fas fa-building text-4xl text-gray-300 mb-3 block"></i>
            <h3 style="font-family:'DM Serif Display',serif; font-size:1.5rem; color:#141517; margin-bottom:8px;">No Properties Found</h3>
            <p class="text-sm text-gray-600 max-w-md mx-auto mb-5">Try adjusting your location, price ceiling, or bedroom/bathroom filters — or submit a bespoke request for our team.</p>
            <div class="flex justify-center gap-3 flex-wrap">
              <a href="/properties" class="btn-primary whitespace-nowrap">Reset Search</a>
              <a href="/#find-next-property" class="px-5 py-3 rounded border border-[#d1cdc3] text-sm font-semibold text-[#141517]" style="text-decoration:none;">Request Property Match</a>
            </div>
          </div>`}
        </div>

        ${sidebarAds.length > 0 ? `
        <aside class="w-full lg:w-[270px] flex-shrink-0 flex flex-col gap-4">
          ${sidebarAds.map(deps.adBanner).join('')}
        </aside>` : ''}
      </div>
    </div>
  </section>

  <!-- OWNERS, AGENTS & DEVELOPERS PORTAL CALLOUT -->
  <section style="background:#F9F9F7; padding:64px 0; border-top:1px solid #e6e2d8; border-bottom:1px solid #e6e2d8;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="bg-white rounded-2xl border border-[#e5e2da] p-8 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-7">
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">For Property Owners, Agents &amp; Developers</p>
          <h2 style="font-family:'DM Serif Display',serif; font-size:clamp(1.75rem,3vw,2.45rem); color:#141517; margin:0 0 12px; line-height:1.15;">
            Reach Verified Buyers &amp; Tenants on PureCrest
          </h2>
          <p class="text-sm text-gray-600 leading-relaxed mb-5 max-w-2xl">
            Create your free Owner, Agent, or Developer account to submit properties for sale, rent, land, or commercial lease across Nigeria and international markets. Track listing approvals, manage photos, respond to enquiries, and boost high-priority properties with Featured promotions.
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-gray-700 font-medium">
            <div class="flex items-center gap-2"><i class="fas fa-check text-[#A8883A]"></i> Free &amp; Featured Plans</div>
            <div class="flex items-center gap-2"><i class="fas fa-check text-[#A8883A]"></i> Dedicated Owner/Agent Portal</div>
            <div class="flex items-center gap-2"><i class="fas fa-check text-[#A8883A]"></i> Verified Agent Profile Page</div>
          </div>
        </div>
        <div class="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
          <a href="/portal/register" class="btn-primary whitespace-nowrap shrink-0">Create Account</a>
          <a href="/portal/login" class="px-5 py-3 rounded border border-[#d1cdc3] text-sm font-semibold text-[#141517] hover:border-[#141517]" style="text-decoration:none;">Sign In to Portal</a>
        </div>
      </div>
    </div>
  </section>

  <!-- HOSPITALITY MANAGEMENT CONTINUITY -->
  <section style="background:#ffffff; padding:56px 0;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="rounded-xl border border-[#e5e2da] p-6 bg-[#F9F9F7]">
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">Hospitality Management</p>
          <h3 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0 0 8px;">Hotel &amp; Hospitality Operations</h3>
          <p class="text-xs text-gray-600 leading-relaxed mb-4">Full operations, OTA optimization, guest communication, and revenue management for hotels and serviced residences.</p>
          <a href="/hospitality" class="text-xs font-bold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">Explore Management &rarr;</a>
        </div>
        <div class="rounded-xl border border-[#e5e2da] p-6 bg-[#F9F9F7]">
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">PureCrest PMS</p>
          <h3 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0 0 8px;">Property Software</h3>
          <p class="text-xs text-gray-600 leading-relaxed mb-4">Manage reservations, front desk check-ins, housekeeping, POS billing, and owner statements in one system.</p>
          <a href="/pms-demo" class="text-xs font-bold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">Request PMS Demo &rarr;</a>
        </div>
        <div class="rounded-xl border border-[#e5e2da] p-6 bg-[#F9F9F7]">
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">Direct Booking Engine</p>
          <h3 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0 0 8px;">Get Your Booking Website</h3>
          <p class="text-xs text-gray-600 leading-relaxed mb-4">Convert guests directly with a fast branded website, live room availability, and instant Book Now checkout.</p>
          <a href="/booking-website" class="text-xs font-bold text-[#141517] hover:text-[#A8883A]" style="text-decoration:none;">See Booking Websites &rarr;</a>
        </div>
      </div>
    </div>
  </section>
  `

  return deps.layout(
    'Properties Marketplace — Sale, Rent, Land & Commercial | Purecrest',
    content,
    '',
    settings,
    {
      description: 'Browse verified residential, commercial, land, and rental properties across Nigeria and international destinations on PureCrest.',
      path: '/properties',
    }
  )
}

// ============================================================
// PUBLIC AGENT DIRECTORY & PROFILE PAGES
// ============================================================
function agentsDirectoryPage(
  deps: MarketplaceDeps,
  agents: any[],
  roleFilter: string,
  searchQ: string,
  settings: Record<string, string>
): string {
  const roleLabel = (r: string) => {
    const m: Record<string, string> = { owner: 'Property Owner', agent: 'Real Estate Agent', developer: 'Developer' }
    return m[r] || 'Real Estate Partner'
  }

  const content = `
  <section style="background:#ffffff; border-bottom:1px solid #e6e2d8; padding:52px 0 36px;">
    <div class="max-w-7xl mx-auto px-6">
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">Trusted Network</p>
          <h1 style="font-family:'DM Serif Display',serif; font-size:clamp(2rem,3.6vw,3rem); color:#141517; margin:0 0 10px;">Verified Agents, Owners &amp; Developers</h1>
          <p class="text-sm text-gray-600 max-w-2xl leading-relaxed">Connect directly with vetted property professionals, estate developers, and landlords listing across Nigeria and international markets.</p>
        </div>
        <a href="/portal/register" class="btn-primary whitespace-nowrap shrink-0">Join as Owner / Agent / Developer</a>
      </div>

      <form method="GET" action="/agents" class="mt-6 bg-[#F9F9F7] rounded-xl border border-[#e5e2da] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label for="agQ" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Search Name, Agency or City</label>
          <input id="agQ" type="text" name="q" value="${escHtml(searchQ)}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] bg-white text-sm" />
        </div>
        <div>
          <label for="agRole" class="block text-[11px] font-bold uppercase tracking-wider text-gray-600 mb-1">Partner Type</label>
          <select id="agRole" name="role" class="w-full px-3.5 py-2.5 rounded-lg border border-[#dcd8cf] bg-white text-sm">
            <option value="">All Partners</option>
            <option value="agent" ${roleFilter === 'agent' ? 'selected' : ''}>Real Estate Agents</option>
            <option value="developer" ${roleFilter === 'developer' ? 'selected' : ''}>Developers</option>
            <option value="owner" ${roleFilter === 'owner' ? 'selected' : ''}>Property Owners</option>
          </select>
        </div>
        <button type="submit" class="px-5 py-2.5 rounded-lg text-sm font-bold text-white cursor-pointer" style="background:var(--forest);">Filter Partners</button>
      </form>
    </div>
  </section>

  <section style="background:#F9F9F7; padding:48px 0 72px;">
    <div class="max-w-7xl mx-auto px-6">
      ${agents.length > 0 ? `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${agents
          .map((ag) => {
            const avatar = ag.profile_photo
              ? `<img src="${escHtml(safeHref(ag.profile_photo))}" alt="${escHtml(ag.name)}" class="w-16 h-16 rounded-full object-cover border border-[#e5e2da] flex-shrink-0" />`
              : `<div class="w-16 h-16 rounded-full bg-[#051C12] text-[#C9A84C] flex items-center justify-center font-bold text-xl flex-shrink-0">${escHtml((ag.name || 'P').slice(0, 1).toUpperCase())}</div>`
            const loc = [ag.city, ag.country].filter(Boolean).join(', ') || 'Nigeria'
            return `
          <a href="/agent/${ag.id}" class="block bg-white rounded-2xl border border-[#e5e2da] p-6 hover:border-[#C9A84C] hover:shadow-md transition-all" style="text-decoration:none;">
            <div class="flex items-start gap-4 mb-4">
              ${avatar}
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h2 style="font-family:'DM Serif Display',serif; font-size:1.2rem; color:#141517; margin:0;" class="truncate">${escHtml(ag.name)}</h2>
                </div>
                <p class="text-xs font-semibold text-[#A8883A] mt-0.5">${escHtml(roleLabel(ag.account_type))}${ag.agency_name ? ` · ${escHtml(ag.agency_name)}` : ''}</p>
                <p class="text-xs text-gray-500 mt-1"><i class="fas fa-map-marker-alt text-[#C9A84C] mr-1"></i>${escHtml(loc)}</p>
              </div>
            </div>
            ${ag.bio ? `<p class="text-xs text-gray-600 line-clamp-2 leading-relaxed mb-4">${escHtml(ag.bio)}</p>` : ''}
            <div class="pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
              <span><strong>${Number(ag.active_listings || ag.listings_count || 0)}</strong> active listing${Number(ag.active_listings || ag.listings_count || 0) === 1 ? '' : 's'}</span>
              <span class="font-bold text-[#141517]">View Profile &rarr;</span>
            </div>
          </a>`
          })
          .join('')}
      </div>` : `
      <div class="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center">
        ${searchQ || roleFilter ? `
        <p class="text-sm text-gray-600 mb-4">No agents or property partners matched your search.</p>
        <a href="/agents" class="btn-primary">Show All Partners</a>
        ` : `
        <p class="text-sm text-gray-600 mb-4">No registered agents, owners, or developers are listed yet.</p>
        <a href="/portal/register" class="btn-primary">Register as Owner / Agent / Developer</a>
        `}
      </div>`}
    </div>
  </section>
  `
  return deps.layout('Verified Agents & Developers | Purecrest', content, '', settings, { path: '/agents' })
}

function agentProfilePage(deps: MarketplaceDeps, agent: any, listings: any[], settings: Record<string, string>): string {
  const roleLabel = agent.account_type === 'developer' ? 'Property Developer' : agent.account_type === 'owner' ? 'Property Owner' : 'Real Estate Agent'
  const waDigits = String(agent.whatsapp || agent.phone || '2349130403970').replace(/[^0-9]/g, '')
  const loc = [agent.city, agent.country].filter(Boolean).join(', ') || 'Nigeria'

  const content = `
  <section style="background:#ffffff; border-bottom:1px solid #e6e2d8; padding:48px 0;">
    <div class="max-w-7xl mx-auto px-6">
      <nav class="text-xs text-gray-500 mb-6 flex items-center gap-2">
        <a href="/" class="hover:text-[#141517]">Home</a><span>/</span>
        <a href="/agents" class="hover:text-[#141517]">Agents &amp; Developers</a><span>/</span>
        <span class="text-gray-800">${escHtml(agent.name)}</span>
      </nav>

      <div class="bg-[#F9F9F7] rounded-2xl border border-[#e5e2da] p-6 md:p-8 flex flex-col md:flex-row gap-6 md:items-center justify-between">
        <div class="flex items-start gap-5">
          ${
            agent.profile_photo
              ? `<img src="${escHtml(safeHref(agent.profile_photo))}" alt="${escHtml(agent.name)}" class="w-20 h-20 md:w-24 md:h-24 rounded-2xl object-cover border border-[#e5e2da] flex-shrink-0" />`
              : `<div class="w-20 h-20 md:w-24 md:h-24 rounded-2xl bg-[#051C12] text-[#C9A84C] flex items-center justify-center text-3xl font-bold flex-shrink-0">${escHtml((agent.name || 'A').slice(0, 1).toUpperCase())}</div>`
          }
          <div>
            <div class="flex items-center gap-2 flex-wrap mb-1">
              <h1 style="font-family:'DM Serif Display',serif; font-size:clamp(1.6rem,3vw,2.25rem); color:#141517; margin:0;">${escHtml(agent.name)}</h1>
              ${agent.is_verified ? `<span class="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-circle"></i> Verified Partner</span>` : ''}
            </div>
            <p class="text-sm font-semibold text-[#A8883A] mb-2">${escHtml(roleLabel)}${agent.agency_name ? ` · ${escHtml(agent.agency_name)}` : ''}</p>
            <div class="flex flex-wrap gap-4 text-xs text-gray-600">
              <span><i class="fas fa-map-marker-alt text-[#C9A84C] mr-1"></i>${escHtml(loc)}</span>
              ${agent.specialization ? `<span><i class="fas fa-tag text-[#C9A84C] mr-1"></i>${escHtml(agent.specialization)}</span>` : ''}
              ${agent.years_experience ? `<span><i class="fas fa-briefcase text-[#C9A84C] mr-1"></i>${Number(agent.years_experience)} yrs experience</span>` : ''}
              ${agent.license_number ? `<span><i class="fas fa-id-badge text-[#C9A84C] mr-1"></i>ID: ${escHtml(agent.license_number)}</span>` : ''}
            </div>
            ${agent.bio ? `<p class="text-sm text-gray-600 mt-3 max-w-2xl leading-relaxed">${escHtml(agent.bio)}</p>` : ''}
          </div>
        </div>
        <div class="flex flex-col sm:flex-row md:flex-col gap-2.5 flex-shrink-0">
          ${waDigits ? `
          <a href="https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello ${agent.name}, I saw your profile on PureCrest.ng`)}" target="_blank" rel="noopener" class="px-5 py-2.5 rounded-lg text-xs font-bold text-white text-center flex items-center justify-center gap-2" style="background:#25d366; text-decoration:none;">
            <i class="fab fa-whatsapp text-sm"></i> WhatsApp Partner
          </a>` : ''}
          ${agent.phone ? `
          <a href="tel:${escHtml(agent.phone)}" class="px-5 py-2.5 rounded-lg border border-[#141517] text-xs font-bold text-[#141517] text-center hover:bg-[#141517] hover:text-white transition-colors" style="text-decoration:none;">
            <i class="fas fa-phone-alt mr-1.5"></i> ${escHtml(agent.phone)}
          </a>` : ''}
        </div>
      </div>
    </div>
  </section>

  <section style="background:#ffffff; padding:48px 0 72px;">
    <div class="max-w-7xl mx-auto px-6">
      <h2 style="font-family:'DM Serif Display',serif; font-size:1.75rem; color:#141517; margin:0 0 24px;">Active Properties by ${escHtml(agent.name)} (${listings.length})</h2>
      ${listings.length > 0 ? `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        ${listings.map(deps.propertyCard).join('')}
      </div>` : `
      <div class="bg-[#F9F9F7] rounded-2xl border border-dashed border-gray-300 p-10 text-center">
        <p class="text-sm text-gray-600 mb-4">This partner does not currently have active listings published.</p>
        <a href="/properties" class="btn-primary">Browse All Properties</a>
      </div>`}
    </div>
  </section>
  `

  return deps.layout(`${agent.name} — Verified Partner | Purecrest`, content, '', settings, { path: `/agent/${agent.id}` })
}

// ============================================================
// OWNER / AGENT / DEVELOPER PORTAL AUTH & DASHBOARD VIEWS
// ============================================================
function portalShell(title: string, user: any, activeTab: string, content: string): string {
  const roleLabel = user.account_type === 'developer' ? 'Developer' : user.account_type === 'agent' ? 'Agent' : 'Property Owner'
  const vStatus = user.is_verified ? 'verified' : (user.verification_status || 'unverified')
  const tabs = [
    { key: 'overview', label: 'Dashboard & Listings', href: '/portal', icon: 'fa-th-large' },
    { key: 'add', label: 'Submit Property', href: '/portal/properties/new', icon: 'fa-plus-circle' },
    { key: 'verify', label: 'Verify ID', href: '/portal/verify', icon: 'fa-id-card' },
    { key: 'enquiries', label: 'Enquiries', href: '/portal?tab=enquiries', icon: 'fa-envelope' },
    { key: 'plans', label: 'Plans & Promotions', href: '/portal/plans', icon: 'fa-star' },
    { key: 'profile', label: 'Profile', href: '/portal/profile', icon: 'fa-user-cog' },
  ]
  return `
  <section style="background:#F9F9F7; min-height:78vh; padding:32px 0 64px;">
    <div class="max-w-7xl mx-auto px-4 sm:px-6">
      <div class="bg-white rounded-2xl border border-[#e5e2da] p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3.5">
          ${
            user.profile_photo
              ? `<img src="${escHtml(safeHref(user.profile_photo))}" alt="${escHtml(user.name)}" class="w-12 h-12 rounded-xl object-cover border border-gray-200" />`
              : `<div class="w-12 h-12 rounded-xl bg-[#051C12] text-[#C9A84C] flex items-center justify-center font-bold text-lg">${escHtml((user.name || 'U').slice(0, 1).toUpperCase())}</div>`
          }
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h1 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0;">${escHtml(user.name)}</h1>
              <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-[#F2F0EB] text-[#141517]">${escHtml(roleLabel)}</span>
              ${
                vStatus === 'verified'
                  ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-circle mr-1"></i>ID Verified</span>`
                  : vStatus === 'pending'
                  ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"><i class="fas fa-clock mr-1"></i>ID Under Review</span>`
                  : vStatus === 'rejected'
                  ? `<a href="/portal/verify" class="text-[11px] font-semibold px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200" style="text-decoration:none;"><i class="fas fa-exclamation-circle mr-1"></i>ID Action Needed</a>`
                  : `<a href="/portal/verify" class="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:border-[#C9A84C]" style="text-decoration:none;"><i class="fas fa-id-card mr-1"></i>Verify ID</a>`
              }
            </div>
            <p class="text-xs text-gray-500 mt-0.5">${escHtml(user.company_name || user.email)} · Plan: <strong class="text-[#A8883A]">${escHtml(user.plan_slug || 'free-listing')}</strong></p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          ${user.agent_id ? `<a href="/agent/${user.agent_id}" target="_blank" class="px-3.5 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50" style="text-decoration:none;"><i class="fas fa-external-link-alt mr-1"></i> Public Profile</a>` : ''}
          <a href="/portal/properties/new" class="btn-primary !py-2 !px-4 !text-xs whitespace-nowrap"><i class="fas fa-plus"></i> Add Property</a>
          <a href="/portal/logout" class="px-3.5 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50" style="text-decoration:none;">Sign Out</a>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 mb-6">
        ${tabs
          .map(
            (t) => `<a href="${t.href}" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === t.key ? 'bg-[#051C12] text-white' : 'bg-white border border-[#e5e2da] text-gray-700 hover:border-[#C9A84C]'
            }" style="text-decoration:none;"><i class="fas ${t.icon}"></i>${t.label}</a>`
          )
          .join('')}
      </div>

      ${content}
    </div>
  </section>
  `
}

function portalLoginPage(deps: MarketplaceDeps, error: string = '', info: string = '', settings: Record<string, string> = {}): string {
  // CRITICAL USER INSTRUCTION: Zero placeholders and zero exposed email or password text on login page!
  const content = `
  <section style="background:#F9F9F7; padding:64px 16px; min-height:74vh;" class="flex items-center justify-center">
    <div class="bg-white rounded-2xl border border-[#e5e2da] shadow-sm p-8 sm:p-10 w-full max-w-md">
      <div class="text-center mb-7">
        <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">PureCrest Partner Portal</p>
        <h1 style="font-family:'DM Serif Display',serif; font-size:2rem; color:#141517; margin:0 0 8px;">Sign In to Your Account</h1>
        <p class="text-xs text-gray-500">Access your Owner, Agent, or Developer dashboard to manage listings and enquiries.</p>
      </div>
      ${error ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-4 text-xs font-medium">${escHtml(error)}</div>` : ''}
      ${info ? `<div class="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg px-4 py-3 mb-4 text-xs font-medium">${escHtml(info)}</div>` : ''}
      <form method="POST" action="/portal/login" class="space-y-4">
        <div>
          <label for="loginEmail" class="block text-xs font-semibold text-gray-700 mb-1.5">Email Address</label>
          <input id="loginEmail" type="email" name="email" required autocomplete="email" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
        </div>
        <div>
          <label for="loginPassword" class="block text-xs font-semibold text-gray-700 mb-1.5">Password</label>
          <input id="loginPassword" type="password" name="password" required autocomplete="current-password" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
        </div>
        <button type="submit" class="w-full btn-primary justify-center !py-3 cursor-pointer" style="border:none;">Sign In</button>
      </form>
      <div class="mt-6 pt-5 border-t border-gray-100 text-center text-xs text-gray-600 space-y-2">
        <p>New to PureCrest Marketplace? <a href="/portal/register" class="font-bold text-[#141517] underline">Create an Owner / Agent Account</a></p>
      </div>
    </div>
  </section>
  `
  return deps.layout('Partner Sign In | Purecrest', content, '', settings, { path: '/portal/login' })
}

function portalRegisterPage(deps: MarketplaceDeps, error: string = '', settings: Record<string, string> = {}): string {
  // Zero placeholder= attributes!
  const content = `
  <section style="background:#F9F9F7; padding:56px 16px; min-height:76vh;">
    <div class="bg-white rounded-2xl border border-[#e5e2da] shadow-sm p-8 sm:p-10 w-full max-w-2xl mx-auto">
      <div class="mb-7">
        <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">Owner · Agent · Developer Onboarding</p>
        <h1 style="font-family:'DM Serif Display',serif; font-size:2rem; color:#141517; margin:0 0 8px;">Create Your Marketplace Account</h1>
        <p class="text-sm text-gray-600">Register to publish properties for sale, rent, or shortlet in Nigeria and international locations.</p>
      </div>
      ${error ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-5 text-xs font-medium">${escHtml(error)}</div>` : ''}
      <form method="POST" action="/portal/register" class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label for="regName" class="block text-xs font-semibold text-gray-700 mb-1">Full Name *</label>
            <input id="regName" type="text" name="name" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="regRole" class="block text-xs font-semibold text-gray-700 mb-1">Account Role *</label>
            <select id="regRole" name="account_type" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]">
              <option value="owner">Property Owner / Landlord</option>
              <option value="agent">Real Estate Agent / Broker</option>
              <option value="developer">Property Developer</option>
            </select>
          </div>
          <div>
            <label for="regEmail" class="block text-xs font-semibold text-gray-700 mb-1">Email Address *</label>
            <input id="regEmail" type="email" name="email" required autocomplete="email" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="regPhone" class="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
            <input id="regPhone" type="tel" name="phone" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="regWa" class="block text-xs font-semibold text-gray-700 mb-1">WhatsApp Number</label>
            <input id="regWa" type="tel" name="whatsapp" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="regCompany" class="block text-xs font-semibold text-gray-700 mb-1">Agency / Company Name</label>
            <input id="regCompany" type="text" name="company_name" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div>
            <label for="regCountry" class="block text-xs font-semibold text-gray-700 mb-1">Primary Country *</label>
            <select id="regCountry" name="country" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]">
              ${SUPPORTED_COUNTRIES.map((cn) => `<option value="${escHtml(cn)}">${escHtml(cn)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label for="regCity" class="block text-xs font-semibold text-gray-700 mb-1">City / State</label>
            <input id="regCity" type="text" name="city" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
          <div class="sm:col-span-2">
            <label for="regPass" class="block text-xs font-semibold text-gray-700 mb-1">Create Password * <span class="font-normal text-gray-400">(minimum 8 characters)</span></label>
            <input id="regPass" type="password" name="password" required minlength="8" autocomplete="new-password" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] bg-white text-sm focus:outline-none focus:border-[#C9A84C]" />
          </div>
        </div>
        <button type="submit" class="w-full btn-primary justify-center !py-3.5 cursor-pointer" style="border:none;">Create Account &amp; Open Dashboard</button>
      </form>
      <p class="text-center text-xs text-gray-600 mt-5 pt-4 border-t border-gray-100">
        Already registered? <a href="/portal/login" class="font-bold text-[#141517] underline">Sign In Here</a>
      </p>
    </div>
  </section>
  `
  return deps.layout('Create Owner / Agent Account | Purecrest', content, '', settings, { path: '/portal/register' })
}

function portalDashboardPage(
  deps: MarketplaceDeps,
  user: any,
  listings: any[],
  enquiries: any[],
  plans: any[],
  activeTab: string,
  flash: { ok?: string; err?: string },
  settings: Record<string, string>
): string {
  const totalViews = listings.reduce((acc, p) => acc + Number(p.views || 0), 0)
  const activeCount = listings.filter((p) => p.status === 'active').length
  const pendingCount = listings.filter((p) => p.status === 'pending').length
  const featuredCount = listings.filter((p) => Number(p.is_featured) === 1).length
  const vStatus = user.is_verified ? 'verified' : (user.verification_status || 'unverified')

  const enqCountByProp = new Map<number, number>()
  for (const inq of enquiries) {
    const pid = Number(inq.property_id || 0)
    if (pid) enqCountByProp.set(pid, (enqCountByProp.get(pid) || 0) + 1)
  }

  const statusPill = (st: string) => {
    const map: Record<string, string> = {
      active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      pending: 'bg-amber-50 text-amber-800 border-amber-200',
      rejected: 'bg-red-50 text-red-700 border-red-200',
      sold: 'bg-slate-100 text-slate-700 border-slate-300',
      rented: 'bg-blue-50 text-blue-700 border-blue-200',
      inactive: 'bg-gray-100 text-gray-600 border-gray-300',
    }
    return `<span class="text-[11px] font-bold uppercase px-2 py-0.5 rounded border ${map[st] || 'bg-gray-100 text-gray-700 border-gray-200'}">${escHtml(st)}</span>`
  }

  const approvalTracker = (p: any) => {
    const st = String(p.status || 'pending')
    const isRejected = st === 'rejected'
    const isLive = ['active', 'sold', 'rented', 'inactive'].includes(st)
    const fmtDate = (d: any) => (d ? String(d).slice(0, 10) : '')
    return `
    <div class="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
      <span class="inline-flex items-center gap-1 font-semibold text-emerald-700">
        <i class="fas fa-check-circle"></i> Submitted${p.created_at ? ` (${escHtml(fmtDate(p.created_at))})` : ''}
      </span>
      <span class="text-gray-300">&rarr;</span>
      <span class="inline-flex items-center gap-1 font-semibold ${isRejected ? 'text-red-700' : isLive ? 'text-emerald-700' : 'text-amber-700'}">
        <i class="fas ${isRejected ? 'fa-times-circle' : isLive ? 'fa-check-circle' : 'fa-hourglass-half'}"></i>
        ${isRejected ? 'Needs Revision' : isLive ? 'Admin Approved' : 'Pending Admin Review'}
      </span>
      <span class="text-gray-300">&rarr;</span>
      <span class="inline-flex items-center gap-1 font-semibold ${isLive ? 'text-emerald-700' : 'text-gray-400'}">
        <i class="fas ${isLive ? 'fa-globe' : 'fa-circle'}"></i>
        ${st === 'active' ? `Live${p.approved_at ? ` (${escHtml(fmtDate(p.approved_at))})` : ''}` : isLive ? escHtml(st.toUpperCase()) : 'Marketplace Publication'}
      </span>
    </div>`
  }

  const bodyHtml = `
  ${flash.ok ? `<div class="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.ok)}</div>` : ''}
  ${flash.err ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.err)}</div>` : ''}

  ${
    vStatus !== 'verified'
      ? `<div class="rounded-2xl border p-4 mb-5 flex flex-wrap items-center justify-between gap-3 ${
          vStatus === 'pending'
            ? 'bg-amber-50/70 border-amber-200 text-amber-900'
            : vStatus === 'rejected'
            ? 'bg-red-50/70 border-red-200 text-red-900'
            : 'bg-white border-[#e5e2da] text-[#141517]'
        }">
        <div class="text-xs">
          <p class="font-bold m-0 mb-0.5">
            ${
              vStatus === 'pending'
                ? '<i class="fas fa-clock mr-1.5 text-amber-700"></i>Identity &amp; Partner Verification Under Review'
                : vStatus === 'rejected'
                ? '<i class="fas fa-exclamation-triangle mr-1.5 text-red-600"></i>ID Verification Needs Attention'
                : '<i class="fas fa-id-card mr-1.5 text-[#A8883A]"></i>Verify Your Identity or Company Registration'
            }
          </p>
          <p class="m-0 opacity-85">
            ${
              vStatus === 'pending'
                ? 'Your uploaded ID / CAC document has been received and is awaiting PureCrest Admin verification.'
                : vStatus === 'rejected'
                ? `Admin note: ${escHtml(user.verification_note || 'Please re-upload a clear ID or business registration document.')}`
                : 'Upload your Government ID, NIN, Passport, or CAC document to earn Verified Partner trust on PureCrest.'
            }
          </p>
        </div>
        <a href="/portal/verify" class="px-4 py-2 rounded-lg bg-[#051C12] text-white text-xs font-bold whitespace-nowrap" style="text-decoration:none;">
          ${vStatus === 'pending' ? 'View ID Status' : vStatus === 'rejected' ? 'Resubmit ID' : 'Verify ID Now'}
        </a>
      </div>`
      : ''
  }
  ${
    user.status === 'inactive'
      ? `<div class="mb-5 rounded-xl border border-amber-200 bg-amber-50/70 text-amber-900 p-4 text-xs">
          <p class="font-bold m-0 mb-0.5"><i class="fas fa-pause-circle mr-1.5 text-amber-700"></i>Public Agent Profile Set to Inactive</p>
          <p class="m-0 opacity-85">An administrator has marked your public profile inactive. You can still manage listings here, while your public agent directory card is hidden.</p>
        </div>`
      : ''
  }

  <!-- KPI ROW -->
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
    ${[
      { label: 'Total Listings', val: listings.length.toLocaleString() },
      { label: 'Active Live', val: activeCount.toLocaleString() },
      { label: 'Pending Approval', val: pendingCount.toLocaleString() },
      { label: 'Total Views', val: totalViews.toLocaleString() },
      { label: 'Enquiries', val: enquiries.length.toLocaleString() },
      { label: 'Featured', val: featuredCount.toLocaleString() },
    ]
      .map(
        (k) => `<div class="bg-white rounded-xl border border-[#e5e2da] p-4">
        <p class="text-[11px] font-semibold uppercase tracking-wider text-gray-500 m-0">${k.label}</p>
        <p class="text-2xl font-bold text-[#141517] mt-1 m-0 tabular-nums">${k.val}</p>
      </div>`
      )
      .join('')}
  </div>

  ${
    activeTab === 'enquiries'
      ? `
  <div class="bg-white rounded-2xl border border-[#e5e2da] overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
      <div>
        <h2 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0;">Property Enquiries Inbox</h2>
        <p class="text-xs text-gray-500 mt-0.5">Direct buyer, tenant, and shortlet guest enquiries for your listings (${totalViews.toLocaleString()} total property views).</p>
      </div>
    </div>
    ${
      enquiries.length > 0
        ? `<div class="divide-y divide-gray-100">
      ${enquiries
        .map(
          (inq) => `
      <div class="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 flex-wrap mb-1">
            <span class="font-bold text-sm text-[#141517]">${escHtml(inq.full_name)}</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F2F0EB] text-gray-700">${escHtml(inq.status || 'new')}</span>
            ${inq.property_title ? `<span class="text-xs text-[#A8883A] font-semibold">${escHtml(inq.property_title)}</span>` : ''}
          </div>
          <p class="text-xs text-gray-600 mb-1">Phone: <strong>${escHtml(inq.phone)}</strong>${inq.email ? ` · Email: ${escHtml(inq.email)}` : ''}</p>
          ${inq.message ? `<p class="text-xs text-gray-700 bg-[#F9F9F7] rounded-lg px-3 py-2 border border-gray-100 mt-1.5">${escHtml(inq.message)}</p>` : ''}
        </div>
        <form method="POST" action="/portal/enquiries/${inq.id}/status" class="flex items-center gap-2 flex-shrink-0">
          <select name="status" class="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white">
            ${['new', 'contacted', 'closed'].map((s) => `<option value="${s}" ${inq.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-[#051C12] text-white text-xs font-semibold cursor-pointer">Update</button>
        </form>
      </div>`
        )
        .join('')}
    </div>`
        : `<div class="p-10 text-center text-sm text-gray-500">No enquiries received yet.</div>`
    }
  </div>`
      : `
  <div class="bg-white rounded-2xl border border-[#e5e2da] overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
      <div>
        <h2 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0;">My Property Listings</h2>
        <p class="text-xs text-gray-500 mt-0.5">Upload properties, track PureCrest approval progress, monitor listing views, edit details, and manage availability.</p>
      </div>
      <a href="/portal/properties/new" class="btn-primary !py-2 !px-4 !text-xs"><i class="fas fa-plus"></i> Upload New Listing</a>
    </div>
    ${
      listings.length > 0
        ? `<div class="divide-y divide-gray-100">
      ${listings
        .map((p) => {
          const imgs = deps.getImages(p)
          const thumb = imgs[0] || ''
          const priceStr = formatMultiPrice(p.price, p.price_period, p.category, p.currency || 'NGN')
          const enqCount = enqCountByProp.get(Number(p.id)) || 0
          return `
      <div class="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="flex items-start gap-4 min-w-0">
          <div class="w-24 h-20 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0 border border-gray-200">
            ${thumb ? `<img src="${escHtml(safeHref(thumb))}" alt="${escHtml(p.title)}" class="w-full h-full object-cover" />` : `<div class="w-full h-full flex items-center justify-center text-gray-400"><i class="fas fa-building"></i></div>`}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap mb-1">
              ${statusPill(p.status || 'pending')}
              ${Number(p.is_featured) === 1 ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-[#C9A84C]/20 text-[#8A6D1F]">Featured</span>` : ''}
              <span class="text-[11px] font-mono text-gray-400">${escHtml(p.listing_id)}</span>
            </div>
            <h3 class="font-bold text-sm text-[#141517] m-0 truncate">${escHtml(p.title)}</h3>
            <p class="text-xs text-gray-600 mt-0.5"><strong>${escHtml(priceStr)}</strong> · ${escHtml(p.area || p.city || p.location)} (${escHtml(p.country || 'Nigeria')})</p>
            <div class="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-gray-600 tabular-nums">
              <span class="inline-flex items-center gap-1 font-semibold text-[#141517]"><i class="fas fa-eye text-[#A8883A]"></i> ${Number(p.views || 0).toLocaleString()} views</span>
              <span class="inline-flex items-center gap-1"><i class="fas fa-envelope text-gray-400"></i> ${enqCount} ${enqCount === 1 ? 'enquiry' : 'enquiries'}</span>
              <span class="inline-flex items-center gap-1"><i class="fas fa-images text-gray-400"></i> ${imgs.length} ${imgs.length === 1 ? 'photo' : 'photos'}</span>
            </div>
            ${approvalTracker(p)}
            ${p.status === 'rejected' && p.rejection_reason ? `<p class="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5 mt-2">Admin Note: ${escHtml(p.rejection_reason)}</p>` : ''}
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
          ${p.status === 'active' ? `<a href="/property/${escHtml(p.listing_id)}" target="_blank" class="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50" style="text-decoration:none;">View Live</a>` : ''}
          <a href="/portal/properties/${p.id}/edit" class="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50" style="text-decoration:none;">${p.status === 'rejected' ? 'Edit &amp; Resubmit' : 'Edit'}</a>
          ${
            p.status !== 'pending' && p.status !== 'rejected'
              ? `<form method="POST" action="/portal/properties/${p.id}/status" class="inline-flex items-center gap-1">
                  <select name="status" class="px-2 py-1.5 rounded-lg border border-gray-200 text-xs bg-white">
                    ${['active', 'sold', 'rented', 'inactive'].map((st) => `<option value="${st}" ${p.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                  <button type="submit" class="px-2.5 py-1.5 rounded-lg bg-[#141517] text-white text-xs font-semibold cursor-pointer">Set</button>
                </form>`
              : ''
          }
          ${
            !Number(p.is_featured)
              ? `<a href="/portal/plans?promote=${p.id}" class="px-3 py-1.5 rounded-lg bg-[#C9A84C] text-[#141517] text-xs font-bold" style="text-decoration:none;">Feature Listing</a>`
              : ''
          }
          <form method="POST" action="/portal/properties/${p.id}/delete" class="inline">
            <button type="submit" class="px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer">Delete</button>
          </form>
        </div>
      </div>`
        })
        .join('')}
    </div>`
        : `<div class="p-12 text-center">
      <p class="text-sm text-gray-600 mb-4">You have not published any property listings yet.</p>
      <a href="/portal/properties/new" class="btn-primary">Upload Your First Property</a>
    </div>`
    }
  </div>
  `
  }`

  return deps.layout('Partner Dashboard | Purecrest', portalShell(user.name, user, activeTab, bodyHtml), '', settings, { path: '/portal' })
}

function portalPropertyFormPage(
  deps: MarketplaceDeps,
  user: any,
  prop: any | null,
  plans: any[],
  errorMsg: string = '',
  settings: Record<string, string> = {}
): string {
  const existingImages = prop ? deps.getImages(prop) : []
  const existingFacilities: string[] = (() => {
    try {
      return JSON.parse(prop?.facilities || '[]')
    } catch {
      return []
    }
  })()

  const formHtml = `
  <div class="bg-white rounded-2xl border border-[#e5e2da] p-6 sm:p-8 max-w-4xl">
    <div class="mb-6 pb-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
      <div>
        <h2 style="font-family:'DM Serif Display',serif; font-size:1.65rem; color:#141517; margin:0;">${prop ? 'Edit Property Listing' : 'Submit New Property Listing'}</h2>
        <p class="text-xs text-gray-500 mt-1">New submissions undergo PureCrest Admin review before going live on the marketplace.</p>
      </div>
      <a href="/portal" class="text-xs font-semibold text-gray-600 hover:text-[#141517]" style="text-decoration:none;">&larr; Back to Dashboard</a>
    </div>

    ${errorMsg ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-5 text-xs font-medium">${escHtml(errorMsg)}</div>` : ''}

    <form method="POST" action="/portal/properties/save" class="space-y-6" id="portalPropForm">
      <input type="hidden" name="id" value="${prop?.id || ''}" />

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="sm:col-span-2">
          <label for="pfTitle" class="block text-xs font-semibold text-gray-700 mb-1">Property Title *</label>
          <input id="pfTitle" type="text" name="title" required value="${escHtml(prop?.title || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="pfCat" class="block text-xs font-semibold text-gray-700 mb-1">Listing Category *</label>
          <select id="pfCat" name="category" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            <option value="buy" ${prop?.category === 'buy' ? 'selected' : ''}>For Sale</option>
            <option value="rent" ${prop?.category === 'rent' ? 'selected' : ''}>For Rent</option>
            <option value="short-let" ${prop?.category === 'short-let' ? 'selected' : ''}>Short Let</option>
            <option value="land" ${prop?.category === 'land' ? 'selected' : ''}>Land</option>
            <option value="commercial" ${prop?.category === 'commercial' ? 'selected' : ''}>Commercial</option>
          </select>
        </div>
        <div>
          <label for="pfType" class="block text-xs font-semibold text-gray-700 mb-1">Property Type *</label>
          <select id="pfType" name="property_type" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${PROPERTY_TYPES.map((t) => `<option value="${escHtml(t)}" ${prop?.property_type === t ? 'selected' : ''}>${escHtml(t)}</option>`).join('')}
          </select>
        </div>

        <div>
          <label for="pfCountry" class="block text-xs font-semibold text-gray-700 mb-1">Country *</label>
          <select id="pfCountry" name="country" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${SUPPORTED_COUNTRIES.map((cn) => `<option value="${escHtml(cn)}" ${(prop?.country || user?.country || 'Nigeria') === cn ? 'selected' : ''}>${escHtml(cn)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="pfCity" class="block text-xs font-semibold text-gray-700 mb-1">City / State *</label>
          <input id="pfCity" type="text" name="city" required value="${escHtml(prop?.city || user?.city || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="pfArea" class="block text-xs font-semibold text-gray-700 mb-1">Neighbourhood / Area *</label>
          <input id="pfArea" type="text" name="area" required value="${escHtml(prop?.area || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="pfAddress" class="block text-xs font-semibold text-gray-700 mb-1">Street Address</label>
          <input id="pfAddress" type="text" name="address" value="${escHtml(prop?.address || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>

        <div>
          <label for="pfCurrency" class="block text-xs font-semibold text-gray-700 mb-1">Currency *</label>
          <select id="pfCurrency" name="currency" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${SUPPORTED_CURRENCIES.map((cur) => `<option value="${cur.code}" ${(prop?.currency || 'NGN') === cur.code ? 'selected' : ''}>${escHtml(cur.label)}</option>`).join('')}
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="pfPrice" class="block text-xs font-semibold text-gray-700 mb-1">Price *</label>
            <input id="pfPrice" type="number" min="0" step="any" name="price" required value="${prop ? Number(prop.price || 0) : ''}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
          </div>
          <div>
            <label for="pfPeriod" class="block text-xs font-semibold text-gray-700 mb-1">Pricing Period</label>
            <select id="pfPeriod" name="price_period" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
              <option value="outright" ${prop?.price_period === 'outright' ? 'selected' : ''}>Outright</option>
              <option value="year" ${prop?.price_period === 'year' ? 'selected' : ''}>Per Year</option>
              <option value="month" ${prop?.price_period === 'month' ? 'selected' : ''}>Per Month</option>
              <option value="night" ${prop?.price_period === 'night' ? 'selected' : ''}>Per Night</option>
              <option value="sqm" ${prop?.price_period === 'sqm' ? 'selected' : ''}>Per Sqm</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:col-span-2">
          <div>
            <label for="pfBeds" class="block text-xs font-semibold text-gray-700 mb-1">Bedrooms</label>
            <input id="pfBeds" type="number" min="0" name="bedrooms" value="${prop ? Number(prop.bedrooms || 0) : 0}" class="w-full px-3 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
          </div>
          <div>
            <label for="pfBaths" class="block text-xs font-semibold text-gray-700 mb-1">Bathrooms</label>
            <input id="pfBaths" type="number" min="0" name="bathrooms" value="${prop ? Number(prop.bathrooms || 0) : 0}" class="w-full px-3 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
          </div>
          <div>
            <label for="pfToilets" class="block text-xs font-semibold text-gray-700 mb-1">Toilets</label>
            <input id="pfToilets" type="number" min="0" name="toilets" value="${prop ? Number(prop.toilets || 0) : 0}" class="w-full px-3 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
          </div>
          <div>
            <label for="pfSqm" class="block text-xs font-semibold text-gray-700 mb-1">Size (sqm)</label>
            <input id="pfSqm" type="number" min="0" step="any" name="size_sqm" value="${prop?.size_sqm || ''}" class="w-full px-3 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
          </div>
        </div>

        <div>
          <label for="pfWa" class="block text-xs font-semibold text-gray-700 mb-1">WhatsApp Contact Number</label>
          <input id="pfWa" type="tel" name="whatsapp_number" value="${escHtml(prop?.whatsapp_number || user?.whatsapp || user?.phone || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="pfPlan" class="block text-xs font-semibold text-gray-700 mb-1">Listing Option</label>
          <select id="pfPlan" name="plan_slug" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${plans
              .map(
                (pl) => `<option value="${escHtml(pl.slug)}" ${(prop?.plan_slug || user?.plan_slug || 'free-listing') === pl.slug ? 'selected' : ''}>${escHtml(pl.name)}${
                  Number(pl.price_ngn || 0) > 0 ? ` — ₦${Number(pl.price_ngn).toLocaleString('en-NG')}` : ' — Free'
                }</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="sm:col-span-2">
          <label for="pfDesc" class="block text-xs font-semibold text-gray-700 mb-1">Property Description</label>
          <textarea id="pfDesc" name="description" rows="4" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">${escHtml(prop?.description || '')}</textarea>
        </div>
        <div class="sm:col-span-2">
          <label for="pfFac" class="block text-xs font-semibold text-gray-700 mb-1">Facilities &amp; Amenities <span class="font-normal text-gray-400">(one per line)</span></label>
          <textarea id="pfFac" name="facilities_raw" rows="4" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">${escHtml(existingFacilities.join('\n'))}</textarea>
        </div>
      </div>

      <!-- PHOTO UPLOAD & GALLERY MANAGER -->
      <div class="p-4 rounded-xl bg-[#F9F9F7] border border-[#e5e2da] space-y-3">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <p class="text-xs font-bold text-[#141517] m-0">Property Images</p>
            <p class="text-[11px] text-gray-500 m-0">Upload high-resolution photos from your device (up to 1.8 MB per image).</p>
          </div>
          <label class="px-3.5 py-2 rounded-lg bg-[#051C12] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <i class="fas fa-upload"></i> Upload Photos
            <input type="file" id="portalImgUploadInput" accept="image/*" multiple class="hidden" />
          </label>
        </div>
        <div id="portalImgUploadStatus" class="hidden text-xs font-medium px-3 py-2 rounded-lg"></div>
        <div id="portalImgGrid" class="grid grid-cols-3 sm:grid-cols-5 gap-3"></div>
        <textarea name="images_raw" id="portalImagesRaw" class="hidden">${escHtml(existingImages.join('\n'))}</textarea>
      </div>

      <div class="flex items-center justify-end gap-3 pt-2">
        <a href="/portal" class="px-5 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700" style="text-decoration:none;">Cancel</a>
        <button type="submit" class="btn-primary !py-2.5 !px-6 cursor-pointer" style="border:none;">${prop ? 'Save Property Changes' : 'Submit Property for Approval'}</button>
      </div>
    </form>
  </div>

  <script>
  (function() {
    var rawEl = document.getElementById('portalImagesRaw');
    var gridEl = document.getElementById('portalImgGrid');
    var statusEl = document.getElementById('portalImgUploadStatus');
    var inputEl = document.getElementById('portalImgUploadInput');
    var images = (rawEl ? rawEl.value : '').split('\\n').map(function(s){ return s.trim(); }).filter(Boolean);

    function syncRaw() {
      if (rawEl) rawEl.value = images.join('\\n');
      renderGrid();
    }

    function setStatus(ok, msg) {
      if (!statusEl) return;
      statusEl.className = ok
        ? 'text-xs font-medium px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200'
        : 'text-xs font-medium px-3 py-2 rounded-lg bg-red-50 text-red-700 border border-red-200';
      statusEl.textContent = msg;
      statusEl.classList.remove('hidden');
    }

    function renderGrid() {
      if (!gridEl) return;
      gridEl.innerHTML = '';
      images.forEach(function(url, idx) {
        var card = document.createElement('div');
        card.className = 'relative rounded-lg overflow-hidden border border-gray-200 bg-white aspect-[4/3] group';
        var img = document.createElement('img');
        img.src = url;
        img.alt = 'Property photo ' + (idx + 1);
        img.className = 'w-full h-full object-cover';
        var rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white text-[11px] flex items-center justify-center cursor-pointer';
        rmBtn.innerHTML = '&times;';
        rmBtn.onclick = function() {
          images.splice(idx, 1);
          syncRaw();
        };
        card.appendChild(img);
        card.appendChild(rmBtn);
        gridEl.appendChild(card);
      });
    }

    if (inputEl) {
      inputEl.addEventListener('change', async function() {
        var files = Array.from(inputEl.files || []);
        if (!files.length) return;
        setStatus(true, 'Uploading ' + files.length + ' photo(s)...');
        for (var i = 0; i < files.length; i++) {
          var fd = new FormData();
          fd.append('image', files[i]);
          try {
            var res = await fetch('/api/portal/upload-image', { method: 'POST', body: fd, credentials: 'same-origin' });
            var data = await res.json();
            if (data && data.success && data.url) {
              images.push(data.url);
            } else {
              setStatus(false, (data && data.error) || 'Failed to upload image.');
            }
          } catch (err) {
            setStatus(false, 'Network error uploading photo.');
          }
        }
        inputEl.value = '';
        syncRaw();
        setStatus(true, images.length + ' photo(s) ready.');
      });
    }

    renderGrid();
  })();
  </script>
  `

  return deps.layout(prop ? 'Edit Property | Partner Portal' : 'Submit Property | Partner Portal', portalShell(user.name, user, 'add', formHtml), '', settings, {
    path: '/portal/properties/new',
  })
}

function portalPlansPage(
  deps: MarketplaceDeps,
  user: any,
  plans: any[],
  userListings: any[],
  subscriptions: any[],
  promotePropertyId: number,
  flash: { ok?: string; err?: string },
  settings: Record<string, string>
): string {
  const html = `
  ${flash.ok ? `<div class="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.ok)}</div>` : ''}
  ${flash.err ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.err)}</div>` : ''}

  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
    ${plans
      .map((pl) => {
        const feats: string[] = (() => {
          try {
            return JSON.parse(pl.features_json || '[]')
          } catch {
            return []
          }
        })()
        const isCurrent = user.plan_slug === pl.slug
        return `
      <div class="bg-white rounded-2xl border ${isCurrent ? 'border-[#C9A84C] ring-1 ring-[#C9A84C]' : 'border-[#e5e2da]'} p-6 flex flex-col">
        <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-1">${escHtml(pl.target_role === 'all' ? 'All Partners' : pl.target_role)}</p>
        <h3 style="font-family:'DM Serif Display',serif; font-size:1.35rem; color:#141517; margin:0 0 8px;">${escHtml(pl.name)}</h3>
        <div class="mb-3 tabular-nums">
          <span class="text-2xl font-bold text-[#141517]">${Number(pl.price_ngn || 0) === 0 ? 'Free' : `₦${Number(pl.price_ngn).toLocaleString('en-NG')}`}</span>
          ${Number(pl.price_usd || 0) > 0 ? `<span class="text-xs text-gray-500 ml-1">/ $${Number(pl.price_usd)}</span>` : ''}
          <span class="block text-[11px] text-gray-500 mt-0.5">${Number(pl.duration_days || 30)} days · Up to ${Number(pl.max_listings || 3)} listings</span>
        </div>
        <p class="text-xs text-gray-600 leading-relaxed mb-4">${escHtml(pl.description)}</p>
        <ul class="space-y-2 mb-5 text-xs text-gray-700 flex-1">
          ${feats.map((f) => `<li class="flex items-start gap-2"><i class="fas fa-check text-[#A8883A] mt-0.5"></i><span>${escHtml(f)}</span></li>`).join('')}
        </ul>
        <form method="POST" action="/portal/plans/subscribe" class="space-y-2.5 pt-3 border-t border-gray-100">
          <input type="hidden" name="plan_slug" value="${escHtml(pl.slug)}" />
          ${
            pl.slug === 'featured-boost' && userListings.length > 0
              ? `<div>
                  <label class="block text-[11px] font-semibold text-gray-700 mb-1">Property to Feature</label>
                  <select name="property_id" class="w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs bg-white">
                    ${userListings.map((lp) => `<option value="${lp.id}" ${Number(lp.id) === promotePropertyId ? 'selected' : ''}>${escHtml(lp.title)}</option>`).join('')}
                  </select>
                </div>`
              : ''
          }
          ${
            Number(pl.price_ngn || 0) > 0
              ? `<div>
                  <label class="block text-[11px] font-semibold text-gray-700 mb-1">Transfer / Payment Reference</label>
                  <input type="text" name="payment_reference" required class="w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs bg-white" />
                </div>`
              : ''
          }
          <button type="submit" class="w-full py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
            isCurrent ? 'bg-gray-100 text-gray-700' : 'bg-[#051C12] text-white hover:opacity-90'
          }">
            ${Number(pl.price_ngn || 0) === 0 ? (isCurrent ? 'Current Plan' : 'Activate Free Plan') : 'Submit Promotion / Plan Request'}
          </button>
        </form>
      </div>`
      })
      .join('')}
  </div>

  <div class="bg-white rounded-2xl border border-[#e5e2da] overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100">
      <h2 style="font-family:'DM Serif Display',serif; font-size:1.3rem; color:#141517; margin:0;">My Subscription &amp; Promotion History</h2>
    </div>
    ${
      subscriptions.length > 0
        ? `<div class="divide-y divide-gray-100">
      ${subscriptions
        .map(
          (s) => `<div class="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <strong class="text-[#141517]">${escHtml(s.plan_slug)}</strong>
            ${s.listing_id ? `<span class="text-gray-500 ml-2">Property: ${escHtml(s.listing_id)}</span>` : ''}
            ${s.payment_reference ? `<span class="text-gray-500 ml-2">Ref: ${escHtml(s.payment_reference)}</span>` : ''}
          </div>
          <span class="px-2.5 py-0.5 rounded font-bold uppercase text-[10px] ${
            s.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
          }">${escHtml(s.status)}</span>
        </div>`
        )
        .join('')}
    </div>`
        : `<div class="p-6 text-xs text-gray-500">No promotional requests or paid subscriptions recorded yet.</div>`
    }
  </div>
  `
  return deps.layout('Listing Plans & Promotions | Purecrest', portalShell(user.name, user, 'plans', html), '', settings, { path: '/portal/plans' })
}

function portalProfilePage(
  deps: MarketplaceDeps,
  user: any,
  flash: { ok?: string; err?: string },
  settings: Record<string, string>
): string {
  const html = `
  ${flash.ok ? `<div class="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.ok)}</div>` : ''}
  ${flash.err ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.err)}</div>` : ''}
  <div class="bg-white rounded-2xl border border-[#e5e2da] p-6 sm:p-8 max-w-3xl">
    <h2 style="font-family:'DM Serif Display',serif; font-size:1.55rem; color:#141517; margin:0 0 18px;">Partner Profile Settings</h2>
    <form method="POST" action="/portal/profile" enctype="multipart/form-data" class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Full Name *</label>
          <input type="text" name="name" required value="${escHtml(user.name || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Partner Role *</label>
          <select name="account_type" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            <option value="owner" ${user.account_type === 'owner' ? 'selected' : ''}>Property Owner</option>
            <option value="agent" ${user.account_type === 'agent' ? 'selected' : ''}>Real Estate Agent</option>
            <option value="developer" ${user.account_type === 'developer' ? 'selected' : ''}>Property Developer</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
          <input type="tel" name="phone" required value="${escHtml(user.phone || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">WhatsApp Number</label>
          <input type="tel" name="whatsapp" value="${escHtml(user.whatsapp || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Agency / Company Name</label>
          <input type="text" name="company_name" value="${escHtml(user.company_name || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Specialization</label>
          <input type="text" name="specialization" value="${escHtml(user.specialization || 'Residential')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Country</label>
          <select name="country" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${SUPPORTED_COUNTRIES.map((cn) => `<option value="${escHtml(cn)}" ${(user.country || 'Nigeria') === cn ? 'selected' : ''}>${escHtml(cn)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">City</label>
          <input type="text" name="city" value="${escHtml(user.city || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">License / Registration ID</label>
          <input type="text" name="license_number" value="${escHtml(user.license_number || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-700 mb-1">Years Experience</label>
          <input type="number" min="0" name="years_experience" value="${Number(user.years_experience || 0)}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-gray-700 mb-1">Profile Photo</label>
          <input type="file" name="profile_photo_file" accept="image/*" class="text-xs text-gray-700" />
        </div>
        <div class="sm:col-span-2">
          <label class="block text-xs font-semibold text-gray-700 mb-1">Professional Bio</label>
          <textarea name="bio" rows="3" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm">${escHtml(user.bio || '')}</textarea>
        </div>
      </div>
      <button type="submit" class="btn-primary cursor-pointer" style="border:none;">Save Profile</button>
    </form>
  </div>
  `
  return deps.layout('Partner Profile | Purecrest', portalShell(user.name, user, 'profile', html), '', settings, { path: '/portal/profile' })
}

function portalVerifyIdPage(
  deps: MarketplaceDeps,
  user: any,
  flash: { ok?: string; err?: string },
  settings: Record<string, string>
): string {
  const vStatus = user.is_verified ? 'verified' : (user.verification_status || 'unverified')
  const docTypes = [
    'NIN Slip / National ID',
    'International Passport',
    "Driver's Licence",
    'CAC Certificate / Corporate Registration',
    'Real Estate Agency Licence (LASRERA / REDAN)',
  ]
  const html = `
  ${flash.ok ? `<div class="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.ok)}</div>` : ''}
  ${flash.err ? `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 mb-5 text-xs font-medium">${escHtml(flash.err)}</div>` : ''}

  <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div class="lg:col-span-7 bg-white rounded-2xl border border-[#e5e2da] p-6 sm:p-8">
      <div class="mb-5 pb-4 border-b border-gray-100">
        <h2 style="font-family:'DM Serif Display',serif; font-size:1.55rem; color:#141517; margin:0;">Identity &amp; Developer Verification</h2>
        <p class="text-xs text-gray-500 mt-1">Upload your government ID or corporate registration (CAC) so PureCrest can verify your Owner, Agent, or Developer account.</p>
      </div>

      <form method="POST" action="/portal/verify" enctype="multipart/form-data" class="space-y-4">
        <div>
          <label for="vidType" class="block text-xs font-semibold text-gray-700 mb-1">ID / Registration Document Type *</label>
          <select id="vidType" name="id_doc_type" required class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white">
            ${docTypes.map((dt) => `<option value="${escHtml(dt)}" ${user.id_doc_type === dt ? 'selected' : ''}>${escHtml(dt)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="vidNum" class="block text-xs font-semibold text-gray-700 mb-1">ID / CAC / Licence Number *</label>
          <input id="vidNum" type="text" name="id_doc_number" required value="${escHtml(user.id_doc_number || user.license_number || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="vidLicense" class="block text-xs font-semibold text-gray-700 mb-1">Agency / Developer Licence Reference (Optional)</label>
          <input id="vidLicense" type="text" name="license_number" value="${escHtml(user.license_number || '')}" class="w-full px-3.5 py-2.5 rounded-lg border border-[#d9d3c7] text-sm bg-white" />
        </div>
        <div>
          <label for="vidFile" class="block text-xs font-semibold text-gray-700 mb-1">Upload Clear Image of ID or CAC Certificate * <span class="font-normal text-gray-400">(JPG, PNG, WEBP up to 1.8 MB)</span></label>
          <input id="vidFile" type="file" name="id_doc_file" accept="image/*" ${user.id_doc_url ? '' : 'required'} class="w-full px-3 py-2 rounded-lg border border-[#d9d3c7] text-xs bg-[#F9F9F7]" />
        </div>
        <button type="submit" class="btn-primary cursor-pointer" style="border:none;">
          ${vStatus === 'pending' ? 'Update Submitted Verification Document' : 'Submit ID for Verification'}
        </button>
      </form>
    </div>

    <div class="lg:col-span-5 space-y-5">
      <div class="bg-white rounded-2xl border border-[#e5e2da] p-6">
        <p class="text-[11px] font-bold uppercase tracking-widest text-[#A8883A] mb-2">Verification Progress</p>
        <h3 style="font-family:'DM Serif Display',serif; font-size:1.3rem; color:#141517; margin:0 0 14px;">
          ${
            vStatus === 'verified'
              ? 'Account Verified'
              : vStatus === 'pending'
              ? 'Under PureCrest Admin Review'
              : vStatus === 'rejected'
              ? 'Verification Rejected — Revision Required'
              : 'Not Yet Submitted'
          }
        </h3>
        <div class="space-y-3 text-xs">
          <div class="flex items-center gap-2.5 ${user.id_doc_url ? 'text-emerald-700 font-semibold' : 'text-gray-400'}">
            <i class="fas ${user.id_doc_url ? 'fa-check-circle' : 'fa-circle'}"></i>
            <span>1. Document Uploaded${user.verification_submitted_at ? ` (${escHtml(String(user.verification_submitted_at).slice(0, 10))})` : ''}</span>
          </div>
          <div class="flex items-center gap-2.5 ${vStatus === 'verified' ? 'text-emerald-700 font-semibold' : vStatus === 'pending' ? 'text-amber-700 font-semibold' : vStatus === 'rejected' ? 'text-red-700 font-semibold' : 'text-gray-400'}">
            <i class="fas ${vStatus === 'verified' ? 'fa-check-circle' : vStatus === 'pending' ? 'fa-hourglass-half' : vStatus === 'rejected' ? 'fa-times-circle' : 'fa-circle'}"></i>
            <span>2. PureCrest Compliance Review</span>
          </div>
          <div class="flex items-center gap-2.5 ${vStatus === 'verified' ? 'text-emerald-700 font-semibold' : 'text-gray-400'}">
            <i class="fas ${vStatus === 'verified' ? 'fa-check-circle' : 'fa-circle'}"></i>
            <span>3. Verified Partner Status Active</span>
          </div>
        </div>
        ${vStatus === 'rejected' && user.verification_note ? `<div class="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">Admin Note: ${escHtml(user.verification_note)}</div>` : ''}
        ${
          user.id_doc_url
            ? `<div class="mt-5 pt-4 border-t border-gray-100">
                <p class="text-[11px] font-semibold text-gray-500 mb-2">Submitted Document (${escHtml(user.id_doc_type || 'ID Document')})</p>
                <a href="${escHtml(safeHref(user.id_doc_url))}" target="_blank" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-[#141517] hover:bg-gray-50" style="text-decoration:none;"><i class="fas fa-file-image text-[#A8883A]"></i> View Uploaded ID Document</a>
              </div>`
            : ''
        }
      </div>
    </div>
  </div>
  `
  return deps.layout('Verify ID | Partner Portal', portalShell(user.name, user, 'verify', html), '', settings, { path: '/portal/verify' })
}

// ============================================================
// ADMIN MARKETPLACE MODERATION, USERS & PLANS DASHBOARD
// ============================================================
function adminMarketplacePage(
  deps: MarketplaceDeps,
  data: {
    tab: string
    statusFilter: string
    listings: any[]
    submissions: any[]
    users: any[]
    plans: any[]
    subscriptions: any[]
  }
): string {
  const { tab, statusFilter, listings, submissions, users, plans, subscriptions } = data

  const content = `
  <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
    <div>
      <p class="text-xs text-slate-500">Review partner submissions, approve or reject listings, verify owners/agents, and configure promotional fees.</p>
    </div>
    <div class="flex flex-wrap gap-2">
      ${[
        ['listings', 'Listings Moderation', 'fa-clipboard-check'],
        ['users', 'Owners, Agents & Developers', 'fa-user-tie'],
        ['plans', 'Plans & Promotions', 'fa-tags'],
      ]
        .map(
          ([k, lbl, ic]) => `<a href="/admin/marketplace?tab=${k}" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
            tab === k ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }"><i class="fas ${ic}"></i>${lbl}</a>`
        )
        .join('')}
    </div>
  </div>

  ${
    tab === 'users'
      ? `
  <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
    <div class="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-800">Registered Owners, Agents &amp; Developers (${users.length})</div>
    <div class="divide-y divide-slate-100">
      ${
        users.length > 0
          ? users
              .map(
                (u) => `
      <div class="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-sm text-slate-900">${escHtml(u.name)}</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">${escHtml(u.account_type || u.role || 'owner')}</span>
            ${
              u.is_verified
                ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">ID Verified</span>`
                : u.verification_status === 'pending'
                ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">ID Pending Review</span>`
                : u.verification_status === 'rejected'
                ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700">ID Rejected</span>`
                : `<span class="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">No ID Submitted</span>`
            }
            ${u.status === 'suspended' ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700">Suspended</span>` : u.status === 'inactive' ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">Inactive</span>` : `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Active</span>`}
          </div>
          <p class="text-xs text-slate-500 mt-0.5">${escHtml(u.email)} · ${escHtml(u.phone || '')} · ${escHtml(u.company_name || 'Independent')} · ${escHtml(u.country || 'Nigeria')} · Plan: <strong>${escHtml(u.plan_slug || 'free-listing')}</strong></p>
          ${
            u.id_doc_type || u.id_doc_number || u.id_doc_url
              ? `<p class="text-xs text-slate-600 mt-1">ID Doc: <strong>${escHtml(u.id_doc_type || 'Document')}</strong>${u.id_doc_number ? ` · Ref: <span class="font-mono">${escHtml(u.id_doc_number)}</span>` : ''}${u.id_doc_url ? ` · <a href="${escHtml(safeHref(u.id_doc_url))}" target="_blank" class="font-semibold text-amber-700 underline">Inspect ID Document</a>` : ''}</p>`
              : ''
          }
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <form method="POST" action="/admin/marketplace/users/${u.id}/verify" class="inline">
            <button type="submit" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              u.is_verified ? 'bg-slate-100 text-slate-700' : 'bg-emerald-600 text-white'
            }">${u.is_verified ? 'Revoke Verification' : 'Verify Partner ID'}</button>
          </form>
          ${
            !u.is_verified && u.id_doc_url
              ? `<form method="POST" action="/admin/marketplace/users/${u.id}/reject-id" class="inline-flex items-center gap-1">
                  <input type="text" name="reason" aria-label="ID rejection reason" class="px-2 py-1.5 border border-slate-200 rounded text-xs w-32" />
                  <button type="submit" class="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer">Reject ID</button>
                </form>`
              : ''
          }
          <form method="POST" action="/admin/marketplace/users/${u.id}/status" class="inline">
            <input type="hidden" name="status" value="${u.status === 'active' || !u.status ? 'inactive' : 'active'}" />
            <button type="submit" class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              u.status === 'active' || !u.status ? 'border-amber-300 text-amber-800 hover:bg-amber-50' : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
            }">${u.status === 'active' || !u.status ? 'Make Inactive' : 'Activate'}</button>
          </form>
          <form method="POST" action="/admin/marketplace/users/${u.id}/status" class="inline">
            <input type="hidden" name="status" value="${u.status === 'suspended' ? 'active' : 'suspended'}" />
            <button type="submit" class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              u.status === 'suspended' ? 'border-emerald-300 text-emerald-700' : 'border-red-200 text-red-700'
            }">${u.status === 'suspended' ? 'Unsuspend' : 'Suspend'}</button>
          </form>
          <form method="POST" action="/admin/marketplace/users/${u.id}/plan" class="inline-flex items-center gap-1">
            <select name="plan_slug" class="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white">
              ${plans.map((pl) => `<option value="${escHtml(pl.slug)}" ${u.plan_slug === pl.slug ? 'selected' : ''}>${escHtml(pl.name)}</option>`).join('')}
            </select>
            <button type="submit" class="px-2.5 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">Assign</button>
          </form>
          <form method="POST" action="/admin/marketplace/users/${u.id}/delete" onsubmit="return confirm('Delete this partner account and remove them from the agents directory?');" class="inline">
            <button type="submit" class="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 text-xs font-semibold cursor-pointer">Delete</button>
          </form>
        </div>
      </div>`
              )
              .join('')
          : `<div class="p-8 text-center text-sm text-slate-500">No marketplace partners have registered yet.</div>`
      }
    </div>
  </div>`
      : tab === 'plans'
      ? `
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
    <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div class="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-800">Promotion &amp; Subscription Requests (${subscriptions.length})</div>
      <div class="divide-y divide-slate-100">
        ${
          subscriptions.length > 0
            ? subscriptions
                .map(
                  (s) => `
        <div class="p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs">
            <p class="font-bold text-slate-900">${escHtml(s.user_name || `User #${s.user_id}`)} — ${escHtml(s.plan_slug)}</p>
            <p class="text-slate-500 mt-0.5">Status: <strong>${escHtml(s.status)}</strong>${s.listing_id ? ` · Listing: ${escHtml(s.listing_id)}` : ''}${s.payment_reference ? ` · Ref: ${escHtml(s.payment_reference)}` : ''}</p>
          </div>
          <div class="flex items-center gap-2">
            ${
              s.status !== 'active'
                ? `<form method="POST" action="/admin/marketplace/subscriptions/${s.id}/approve">
                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Approve &amp; Activate</button>
                  </form>`
                : `<span class="text-xs font-bold text-emerald-700">Active</span>`
            }
          </div>
        </div>`
                )
                .join('')
            : `<div class="p-8 text-center text-sm text-slate-500">No promotion or subscription requests yet.</div>`
        }
      </div>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div class="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-800">Configure Free &amp; Paid Listing Tiers</div>
      <div class="divide-y divide-slate-100">
        ${plans
          .map(
            (pl) => `
        <form method="POST" action="/admin/marketplace/plans/${pl.id}/save" class="p-4 space-y-3">
          <div class="flex items-center justify-between">
            <span class="font-bold text-sm text-slate-900">${escHtml(pl.name)} <code class="text-[11px] font-mono text-slate-400">${escHtml(pl.slug)}</code></span>
            <label class="text-xs flex items-center gap-1.5"><input type="checkbox" name="is_active" value="1" ${pl.is_active ? 'checked' : ''} /> Active</label>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[11px] text-slate-500">Fee (NGN)</label>
              <input type="number" min="0" name="price_ngn" value="${Number(pl.price_ngn || 0)}" class="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
            </div>
            <div>
              <label class="block text-[11px] text-slate-500">Fee (USD)</label>
              <input type="number" min="0" name="price_usd" value="${Number(pl.price_usd || 0)}" class="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
            </div>
            <div>
              <label class="block text-[11px] text-slate-500">Duration (Days)</label>
              <input type="number" min="1" name="duration_days" value="${Number(pl.duration_days || 30)}" class="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
            </div>
          </div>
          <button type="submit" class="px-3 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold cursor-pointer">Save Tier Pricing</button>
        </form>`
          )
          .join('')}
      </div>
    </div>
  </div>`
      : `
  <div class="flex flex-wrap gap-2 mb-4">
    ${[
      ['pending', 'Pending Approval'],
      ['active', 'Active Listings'],
      ['rejected', 'Rejected'],
      ['all', 'All Properties'],
    ]
      .map(
        ([st, lbl]) => `<a href="/admin/marketplace?tab=listings&status=${st}" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${
          statusFilter === st ? 'bg-amber-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
        }">${lbl}</a>`
      )
      .join('')}
  </div>

  ${
    submissions.length > 0
      ? `<div class="bg-amber-50/70 rounded-xl border border-amber-200 p-4 mb-5">
          <p class="font-bold text-xs text-amber-900 mb-2">Legacy Public Submissions Pending (${submissions.length})</p>
          <div class="space-y-2">
            ${submissions
              .map(
                (sub) => `<div class="bg-white rounded-lg p-3 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span><strong>${escHtml(sub.title)}</strong> · ${escHtml(sub.submitter_name || '')} (${escHtml(sub.submitter_phone || '')})</span>
                  <div class="flex gap-2">
                    <form method="POST" action="/admin/submissions/${sub.id}/approve"><button type="submit" class="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer">Approve</button></form>
                    <a href="/admin/submissions/${sub.id}" class="px-2.5 py-1 rounded border border-slate-200 text-slate-700 font-semibold">Inspect</a>
                  </div>
                </div>`
              )
              .join('')}
          </div>
        </div>`
      : ''
  }

  <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
    <div class="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-800">Marketplace Listings (${listings.length})</div>
    <div class="divide-y divide-slate-100">
      ${
        listings.length > 0
          ? listings
              .map(
                (p) => `
      <div class="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 flex-wrap mb-1">
            <span class="text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
              p.status === 'active' ? 'bg-emerald-100 text-emerald-800' : p.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
            }">${escHtml(p.status)}</span>
            ${p.is_verified ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Verified</span>` : ''}
            ${p.is_featured ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700">Featured</span>` : ''}
            <span class="text-[11px] font-mono text-slate-400">${escHtml(p.listing_id)}</span>
          </div>
          <h3 class="font-bold text-sm text-slate-900">${escHtml(p.title)}</h3>
          <p class="text-xs text-slate-500 mt-0.5">${escHtml(formatMultiPrice(p.price, p.price_period, p.category, p.currency || 'NGN'))} · ${escHtml(p.area || p.city || p.location)} (${escHtml(p.country || 'Nigeria')})${p.owner_name ? ` · Owner/Agent: ${escHtml(p.owner_name)}` : ''}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <form method="POST" action="/admin/marketplace/properties/${p.id}/approve" class="inline">
            <button type="submit" class="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">Approve &amp; Verify</button>
          </form>
          <form method="POST" action="/admin/marketplace/properties/${p.id}/toggle-verified" class="inline">
            <button type="submit" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">${p.is_verified ? 'Unverify' : 'Verify'}</button>
          </form>
          <form method="POST" action="/admin/marketplace/properties/${p.id}/toggle-featured" class="inline">
            <button type="submit" class="px-3 py-1.5 rounded-lg border border-amber-300 text-xs font-semibold text-amber-800 cursor-pointer">${p.is_featured ? 'Unfeature' : 'Feature'}</button>
          </form>
          <form method="POST" action="/admin/marketplace/properties/${p.id}/reject" class="inline-flex items-center gap-1">
            <input type="text" name="reason" aria-label="Rejection note" class="px-2 py-1.5 border border-slate-200 rounded text-xs w-36" />
            <button type="submit" class="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer">Reject</button>
          </form>
          <a href="/admin/properties/${p.id}/edit" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700">Edit</a>
          <form method="POST" action="/admin/marketplace/properties/${p.id}/delete" class="inline">
            <button type="submit" class="px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 cursor-pointer">Delete</button>
          </form>
        </div>
      </div>`
              )
              .join('')
          : `<div class="p-8 text-center text-sm text-slate-500">No properties in this queue.</div>`
      }
    </div>
  </div>
  `
  }
  `

  return deps.adminLayout('Marketplace Moderation & Plans', content, 'marketplace')
}

function adminAgentsPage(
  deps: MarketplaceDeps,
  data: {
    agents: any[]
    statusFilter: string
    searchQ: string
    counts: { total: number; active: number; inactive: number; suspended: number }
  }
): string {
  const { agents, statusFilter, searchQ, counts } = data

  const content = `
  <div class="space-y-5">
    <div class="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <p class="text-[11px] font-bold uppercase tracking-wider text-amber-600">PureCrest Partner Network</p>
        <h2 class="text-lg font-bold text-slate-900 mt-0.5">Registered Agents, Owners &amp; Developers</h2>
        <p class="text-xs text-slate-500 mt-0.5">Verify identities, toggle agents between Active and Inactive (hides from public directory), or permanently delete accounts.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <a href="/admin/dashboard" class="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <i class="fas fa-arrow-left mr-1"></i>Back to Dashboard
        </a>
        <a href="/admin/marketplace?tab=users" class="px-3.5 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100">
          <i class="fas fa-id-card mr-1"></i>Partner ID Queue
        </a>
      </div>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <a href="/admin/agents?status=all" class="bg-white rounded-xl p-4 border ${statusFilter === 'all' ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'} hover:border-slate-400 transition-colors">
        <p class="text-xs text-slate-500 font-medium">Total Agents</p>
        <p class="text-2xl font-bold text-slate-900 mt-1 tabular-nums">${counts.total}</p>
      </a>
      <a href="/admin/agents?status=active" class="bg-white rounded-xl p-4 border ${statusFilter === 'active' ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'} hover:border-emerald-400 transition-colors">
        <p class="text-xs text-emerald-700 font-medium">Active Agents</p>
        <p class="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">${counts.active}</p>
      </a>
      <a href="/admin/agents?status=inactive" class="bg-white rounded-xl p-4 border ${statusFilter === 'inactive' ? 'border-amber-600 ring-1 ring-amber-600' : 'border-slate-200'} hover:border-amber-400 transition-colors">
        <p class="text-xs text-amber-700 font-medium">Inactive (Hidden)</p>
        <p class="text-2xl font-bold text-amber-700 mt-1 tabular-nums">${counts.inactive}</p>
      </a>
      <a href="/admin/agents?status=suspended" class="bg-white rounded-xl p-4 border ${statusFilter === 'suspended' ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-200'} hover:border-red-400 transition-colors">
        <p class="text-xs text-red-700 font-medium">Suspended</p>
        <p class="text-2xl font-bold text-red-700 mt-1 tabular-nums">${counts.suspended}</p>
      </a>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        ${[
          { key: 'all', label: `All (${counts.total})` },
          { key: 'active', label: `Active (${counts.active})` },
          { key: 'inactive', label: `Inactive (${counts.inactive})` },
          { key: 'suspended', label: `Suspended (${counts.suspended})` },
        ]
          .map(
            (tab) =>
              `<a href="/admin/agents?status=${tab.key}${searchQ ? `&q=${encodeURIComponent(searchQ)}` : ''}" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${
                statusFilter === tab.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }">${tab.label}</a>`
          )
          .join('')}
      </div>
      <form method="GET" action="/admin/agents" class="flex items-center gap-2">
        <input type="hidden" name="status" value="${escHtml(statusFilter)}" />
        <label for="agentSearchInput" class="text-xs font-semibold text-slate-600">Search:</label>
        <input id="agentSearchInput" type="text" name="q" value="${escHtml(searchQ)}" class="px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:border-amber-500 w-52" />
        <button type="submit" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer">Filter</button>
        ${searchQ ? `<a href="/admin/agents?status=${encodeURIComponent(statusFilter)}" class="text-xs font-semibold text-slate-500 hover:text-slate-800">Reset</a>` : ''}
      </form>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
        <span class="font-bold text-sm text-slate-800">Agents &amp; Partners (${agents.length})</span>
      </div>
      <div class="divide-y divide-slate-100">
        ${
          agents.length > 0
            ? agents
                .map((ag) => {
                  const st = String(ag.status || 'active').toLowerCase()
                  const isActive = st === 'active'
                  const isInactive = st === 'inactive'
                  const isSuspended = st === 'suspended'
                  const roleLabel = ag.account_type === 'developer' ? 'Developer' : ag.account_type === 'owner' ? 'Property Owner' : 'Real Estate Agent'
                  const statusBadge = isActive
                    ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Active</span>`
                    : isInactive
                      ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">Inactive</span>`
                      : `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-800">Suspended</span>`
                  const returnPath = `/admin/agents?status=${encodeURIComponent(statusFilter)}${searchQ ? `&q=${encodeURIComponent(searchQ)}` : ''}`
                  return `
        <div class="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70">
          <div class="flex items-start gap-3 min-w-0">
            <div class="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm flex-shrink-0 overflow-hidden">
              ${
                ag.photo_url
                  ? `<img src="${escHtml(ag.photo_url)}" alt="${escHtml(ag.name)}" class="w-full h-full object-cover" />`
                  : escHtml((ag.name || 'A').charAt(0).toUpperCase())
              }
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap mb-1">
                <span class="font-bold text-sm text-slate-900">${escHtml(ag.name)}</span>
                ${statusBadge}
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">${escHtml(roleLabel)}</span>
                ${ag.is_verified ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-circle mr-1"></i>Verified</span>` : ''}
                ${ag.verification_status === 'pending' ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">ID Pending Review</span>` : ''}
              </div>
              <p class="text-xs text-slate-500">
                ${ag.agency_name ? `${escHtml(ag.agency_name)} · ` : ''}${escHtml(ag.email || 'No email')} · ${escHtml(ag.phone || 'No phone')} · ${escHtml([ag.city, ag.country].filter(Boolean).join(', ') || 'Location unset')} · ${Number(ag.listings_total || 0)} listing(s)
              </p>
              ${
                ag.id_doc_url && ag.user_id
                  ? `<p class="text-[11px] mt-1"><a href="/portal/id-doc/${ag.user_id}" target="_blank" class="font-semibold text-blue-600 hover:underline"><i class="fas fa-id-card mr-1"></i>Inspect ID Document</a></p>`
                  : ''
              }
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 flex-shrink-0">
            ${
              isActive
                ? `<a href="/agent/${ag.id}" target="_blank" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100">Public Profile</a>`
                : ''
            }
            <form method="POST" action="/admin/agents/${ag.id}/verify" class="inline">
              <input type="hidden" name="return_to" value="${escHtml(returnPath)}" />
              <button type="submit" class="px-3 py-1.5 rounded-lg border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer">${ag.is_verified ? 'Unverify' : 'Verify'}</button>
            </form>
            <form method="POST" action="/admin/agents/${ag.id}/status" class="inline">
              <input type="hidden" name="return_to" value="${escHtml(returnPath)}" />
              <input type="hidden" name="status" value="${isActive ? 'inactive' : 'active'}" />
              <button type="submit" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                isActive ? 'bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100' : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }">${isActive ? 'Make Inactive' : 'Activate'}</button>
            </form>
            ${
              !isSuspended
                ? `<form method="POST" action="/admin/agents/${ag.id}/status" class="inline">
                    <input type="hidden" name="return_to" value="${escHtml(returnPath)}" />
                    <input type="hidden" name="status" value="suspended" />
                    <button type="submit" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">Suspend</button>
                  </form>`
                : ''
            }
            <form method="POST" action="/admin/agents/${ag.id}/delete" class="inline" onsubmit="return confirm('Permanently delete agent ${escHtml(ag.name).replace(/'/g, '')} and linked partner account? Listings will remain intact without an agent link.')">
              <input type="hidden" name="return_to" value="${escHtml(returnPath)}" />
              <button type="submit" class="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"><i class="fas fa-trash-alt mr-1"></i>Delete</button>
            </form>
          </div>
        </div>`
                })
                .join('')
            : `<div class="p-10 text-center text-sm text-slate-500">No agents matched this filter.</div>`
        }
      </div>
    </div>
  </div>`

  return deps.adminLayout('Agents & Partners', content, 'agents')
}

// ============================================================
// ROUTE REGISTRATION
// ============================================================
export function registerMarketplaceRoutes(app: Hono<any>, deps: MarketplaceDeps): void {
  // Public Agents Directory
  app.get('/agents', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const settings = await deps.getSiteSettings(db)
    const roleFilter = (c.req.query('role') || '').trim()
    const searchQ = (c.req.query('q') || '').trim()

    let where = `WHERE a.status = 'active' AND a.user_id IS NOT NULL AND LOWER(COALESCE(a.email,'')) NOT IN ('amara@purecrest.ng','emeka@purecrest.ng','fatima@purecrest.ng')`
    const params: any[] = []
    if (roleFilter) {
      where += ` AND a.account_type = ?`
      params.push(roleFilter)
    }
    if (searchQ) {
      where += ` AND (a.name LIKE ? OR a.agency_name LIKE ? OR a.city LIKE ? OR a.country LIKE ? OR a.specialization LIKE ?)`
      params.push(`%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`)
    }

    let agents: any[] = []
    try {
      const res = await db
        .prepare(
          `SELECT a.*, (SELECT COUNT(*) FROM properties p WHERE p.agent_id = a.id AND p.status = 'active') as active_listings
           FROM agents a ${where}
           ORDER BY a.is_verified DESC, active_listings DESC, a.created_at DESC LIMIT 60`
        )
        .bind(...params)
        .all()
      agents = (res.results || []) as any[]
    } catch {}

    return c.html(agentsDirectoryPage(deps, agents, roleFilter, searchQ, settings))
  })

  // Public Agent / Partner Profile Page
  app.get('/agent/:id', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const settings = await deps.getSiteSettings(db)
    const id = c.req.param('id')
    try {
      const agent = (await db.prepare(`SELECT * FROM agents WHERE id = ? AND status = 'active'`).bind(id).first()) as any
      if (!agent) return c.html(deps.notFoundPage(settings), 404)
      const listingsRes = await db
        .prepare(
          `SELECT * FROM properties WHERE status = 'active' AND (agent_id = ? OR (owner_user_id IS NOT NULL AND owner_user_id = ?)) ORDER BY is_featured DESC, created_at DESC`
        )
        .bind(agent.id, agent.user_id || -1)
        .all()
      const listings = (listingsRes.results || []) as any[]
      return c.html(agentProfilePage(deps, agent, listings, settings))
    } catch {
      return c.html(deps.notFoundPage(settings), 404)
    }
  })

  // Partner Auth: Register / Login / Logout
  app.get('/portal/register', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const existing = await getPortalSessionUser(c)
    if (existing) return c.redirect('/portal')
    const settings = await deps.getSiteSettings(db)
    return c.html(portalRegisterPage(deps, '', settings))
  })

  app.post('/portal/register', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const settings = await deps.getSiteSettings(db)
    if (!verifySameOrigin(c)) return c.html(portalRegisterPage(deps, 'Invalid request origin.', settings), 403)

    const body = await c.req.parseBody()
    const name = deps.firstStr(body.name).trim()
    const email = deps.firstStr(body.email).trim().toLowerCase()
    const phone = deps.firstStr(body.phone).trim()
    const whatsapp = deps.firstStr(body.whatsapp).trim() || phone
    const accountTypeRaw = deps.firstStr(body.account_type).trim()
    const accountType = ['owner', 'agent', 'developer'].includes(accountTypeRaw) ? accountTypeRaw : 'owner'
    const companyName = deps.firstStr(body.company_name).trim()
    const country = deps.firstStr(body.country).trim() || 'Nigeria'
    const city = deps.firstStr(body.city).trim()
    const password = deps.firstStr(body.password)

    if (!name || !email || !phone || password.length < 8) {
      return c.html(portalRegisterPage(deps, 'Please provide your full name, valid email, phone number, and a password of at least 8 characters.', settings), 400)
    }

    try {
      const dupe = await db.prepare(`SELECT id FROM users WHERE LOWER(email) = ?`).bind(email).first()
      if (dupe) {
        return c.html(portalRegisterPage(deps, 'An account with that email address already exists. Please sign in.', settings), 409)
      }
      const pwHash = await hashPassword(password)
      const ins = await db
        .prepare(
          `INSERT INTO users (name, email, phone, password_hash, role, account_type, company_name, whatsapp, city, country, plan_slug, subscription_status, status, is_verified)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(name, email, phone, pwHash, accountType, accountType, companyName, whatsapp, city, country, 'free-listing', 'free', 'active', 0)
        .run()
      const userId = Number(ins.meta.last_row_id)
      await syncUserToAgentProfile(db, userId)
      const user = await db.prepare(`SELECT * FROM users WHERE id = ?`).bind(userId).first()
      if (user) {
        await createPortalSessionCookie(c, user as any)
      }
      return c.redirect('/portal')
    } catch (e: any) {
      return c.html(portalRegisterPage(deps, 'Could not complete registration. Please check your details and try again.', settings), 500)
    }
  })

  app.get('/portal/login', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const existing = await getPortalSessionUser(c)
    if (existing) return c.redirect('/portal')
    const settings = await deps.getSiteSettings(db)
    return c.html(portalLoginPage(deps, '', '', settings))
  })

  app.post('/portal/login', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const settings = await deps.getSiteSettings(db)
    if (!verifySameOrigin(c)) return c.html(portalLoginPage(deps, 'Invalid request origin.', '', settings), 403)

    const body = await c.req.parseBody()
    const email = deps.firstStr(body.email).trim().toLowerCase()
    const password = deps.firstStr(body.password)

    if (!email || !password) {
      return c.html(portalLoginPage(deps, 'Email and password are required.', '', settings), 400)
    }

    try {
      const user = (await db.prepare(`SELECT * FROM users WHERE LOWER(email) = ?`).bind(email).first()) as any
      if (!user || !(await verifyPassword(password, user.password_hash || ''))) {
        return c.html(portalLoginPage(deps, 'Invalid credentials.', '', settings), 401)
      }
      if (user.status === 'suspended') {
        return c.html(portalLoginPage(deps, 'This account has been suspended. Please contact PureCrest support.', '', settings), 403)
      }
      await createPortalSessionCookie(c, user)
      return c.redirect('/portal')
    } catch {
      return c.html(portalLoginPage(deps, 'Authentication failed. Please try again.', '', settings), 500)
    }
  })

  app.get('/portal/logout', (c) => {
    clearPortalSessionCookie(c)
    return c.redirect('/portal/login')
  })

  // Authenticated Portal Dashboard
  app.get('/portal', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const tab = (c.req.query('tab') || 'overview').trim()
    const saved = c.req.query('saved') === '1'
    const deleted = c.req.query('deleted') === '1'

    let listings: any[] = []
    let enquiries: any[] = []
    let plans: any[] = []
    try {
      listings = ((
        await db
          .prepare(
            `SELECT * FROM properties WHERE owner_user_id = ? OR (agent_id IS NOT NULL AND agent_id = ?) ORDER BY created_at DESC`
          )
          .bind(user.id, user.agent_id || -1)
          .all()
      ).results || []) as any[]

      enquiries = ((
        await db
          .prepare(
            `SELECT i.*, p.title as property_title
             FROM inquiries i
             LEFT JOIN properties p ON p.id = i.property_id
             WHERE i.assigned_agent_id = ?
                OR p.owner_user_id = ?
                OR p.agent_id = ?
             ORDER BY i.created_at DESC LIMIT 100`
          )
          .bind(user.agent_id || -1, user.id, user.agent_id || -1)
          .all()
      ).results || []) as any[]

      plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
    } catch {}

    const flash = saved
      ? { ok: 'Property saved! New submissions go live once approved by PureCrest Admin.' }
      : deleted
      ? { ok: 'Property deleted.' }
      : {}

    return c.html(portalDashboardPage(deps, user, listings, enquiries, plans, tab, flash, settings))
  })

  // Add / Edit Property Form
  app.get('/portal/properties/new', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
    return c.html(portalPropertyFormPage(deps, user, null, plans, '', settings))
  })

  app.get('/portal/properties/:id/edit', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const propId = parseInt(c.req.param('id') || '0', 10)
    const prop = (await db
      .prepare(`SELECT * FROM properties WHERE id = ? AND (owner_user_id = ? OR (agent_id IS NOT NULL AND agent_id = ?))`)
      .bind(propId, user.id, user.agent_id || -1)
      .first()) as any
    if (!prop) return c.redirect('/portal')
    const plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
    return c.html(portalPropertyFormPage(deps, user, prop, plans, '', settings))
  })

  // Portal Image Upload (Authenticated Owner/Agent/Developer)
  app.post('/api/portal/upload-image', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    if (!verifySameOrigin(c)) return c.json({ success: false, error: 'Invalid origin' }, 403)
    const user = await getPortalSessionUser(c)
    if (!user) return c.json({ success: false, error: 'Authentication required' }, 401)
    try {
      const body = await c.req.parseBody()
      const file = (Array.isArray(body['image']) ? body['image'][0] : body['image']) as File | null
      const saved = await deps.saveImageToMediaUploads(db, file, {
        uploaderType: user.account_type || 'agent',
        fallbackName: `portal-${user.id}`,
      })
      if (!saved.ok) return c.json({ success: false, error: saved.error }, 400)
      await db.prepare(`UPDATE media_uploads SET uploader_id = ? WHERE id = ?`).bind(user.id, saved.mediaId).run().catch(() => {})
      return c.json({ success: true, media_id: saved.mediaId, url: saved.url })
    } catch (e: any) {
      return c.json({ success: false, error: 'Upload failed' }, 500)
    }
  })

  // Portal Save Property
  app.post('/portal/properties/save', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)

    const body = await c.req.parseBody({ all: true })
    const propId = parseInt(deps.firstStr(body.id).trim() || '0', 10)
    const title = deps.firstStr(body.title).trim()
    const category = deps.firstStr(body.category).trim() || 'buy'
    const propertyType = deps.firstStr(body.property_type).trim() || 'Apartment'
    const country = deps.firstStr(body.country).trim() || 'Nigeria'
    const city = deps.firstStr(body.city).trim() || (country === 'Nigeria' ? 'Abuja' : '')
    const area = deps.firstStr(body.area).trim() || city
    const address = deps.firstStr(body.address).trim()
    const currency = deps.firstStr(body.currency).trim() || 'NGN'
    const price = parseFloat(deps.firstStr(body.price)) || 0
    const pricePeriod = deps.firstStr(body.price_period).trim() || (category === 'short-let' ? 'night' : 'outright')
    const bedrooms = parseInt(deps.firstStr(body.bedrooms), 10) || 0
    const bathrooms = parseInt(deps.firstStr(body.bathrooms), 10) || 0
    const toilets = parseInt(deps.firstStr(body.toilets), 10) || 0
    const sizeSqm = parseFloat(deps.firstStr(body.size_sqm)) || 0
    const whatsappNumber = deps.firstStr(body.whatsapp_number).trim() || user.whatsapp || user.phone || ''
    const planSlug = deps.firstStr(body.plan_slug).trim() || user.plan_slug || 'free-listing'
    const description = deps.firstStr(body.description).trim()
    const facilities = deps
      .firstStr(body.facilities_raw)
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    const images = deps
      .firstStr(body.images_raw)
      .split('\n')
      .map((s) => s.trim())
      .filter((u) => Boolean(u) && (u.startsWith('/api/media/') || u.startsWith('/assets/') || /^https?:\/\//i.test(u)))

    if (!title || !area) {
      const plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
      return c.html(portalPropertyFormPage(deps, user, null, plans, 'Property title and neighbourhood/area are required.', settings), 400)
    }

    const agentId = user.agent_id || (await syncUserToAgentProfile(db, user.id))
    const location = [area, city, country !== 'Nigeria' ? country : ''].filter(Boolean).join(', ')

    try {
      if (propId) {
        const owned = (await db
          .prepare(`SELECT id, status FROM properties WHERE id = ? AND (owner_user_id = ? OR (agent_id IS NOT NULL AND agent_id = ?))`)
          .bind(propId, user.id, agentId || -1)
          .first()) as any
        if (!owned) return c.redirect('/portal')

        const nextStatus = owned.status === 'rejected' ? 'pending' : owned.status
        await db
          .prepare(
            `UPDATE properties SET title=?, description=?, property_type=?, category=?, price=?, price_period=?, bedrooms=?, bathrooms=?, toilets=?, size_sqm=?, location=?, address=?, area=?, city=?, country=?, currency=?, whatsapp_number=?, facilities=?, images=?, plan_slug=?, status=?, agent_id=?, owner_user_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
          )
          .bind(
            title,
            description,
            propertyType,
            category,
            price,
            pricePeriod,
            bedrooms,
            bathrooms,
            toilets,
            sizeSqm,
            location,
            address,
            area,
            city,
            country,
            currency,
            whatsappNumber,
            JSON.stringify(facilities),
            JSON.stringify(images),
            planSlug,
            nextStatus,
            agentId,
            user.id,
            propId
          )
          .run()
      } else {
        const listingId = `PC-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`
        const ins = await db
          .prepare(
            `INSERT INTO properties (listing_id, title, description, property_type, category, price, price_period, bedrooms, bathrooms, toilets, size_sqm, location, address, area, city, country, currency, whatsapp_number, facilities, images, agent_id, owner_user_id, plan_slug, status, is_verified, is_featured, views)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
          )
          .bind(
            listingId,
            title,
            description,
            propertyType,
            category,
            price,
            pricePeriod,
            bedrooms,
            bathrooms,
            toilets,
            sizeSqm,
            location,
            address,
            area,
            city,
            country,
            currency,
            whatsappNumber,
            JSON.stringify(facilities),
            JSON.stringify(images),
            agentId,
            user.id,
            planSlug,
            'pending',
            0,
            0,
            0
          )
          .run()

        const newId = Number(ins.meta.last_row_id || 0)
        for (const u of images) {
          const m = u.match(/^\/api\/media\/(\d+)$/)
          if (m && newId) {
            await db.prepare(`UPDATE media_uploads SET property_id = ? WHERE id = ? AND uploader_id = ?`).bind(newId, parseInt(m[1], 10), user.id).run().catch(() => {})
          }
        }
      }
      return c.redirect('/portal?saved=1')
    } catch (e: any) {
      const plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
      return c.html(portalPropertyFormPage(deps, user, null, plans, 'Could not save listing. Please verify your entries.', settings), 500)
    }
  })

  // Portal Status Update (Owner/Agent can mark active/sold/rented/inactive once approved)
  app.post('/portal/properties/:id/status', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)
    const propId = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const nextStatus = deps.firstStr(body.status).trim()
    if (!['active', 'sold', 'rented', 'inactive'].includes(nextStatus)) return c.redirect('/portal')

    const owned = (await db
      .prepare(`SELECT id, status FROM properties WHERE id = ? AND (owner_user_id = ? OR (agent_id IS NOT NULL AND agent_id = ?))`)
      .bind(propId, user.id, user.agent_id || -1)
      .first()) as any
    if (owned && owned.status !== 'pending' && owned.status !== 'rejected') {
      await db.prepare(`UPDATE properties SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(nextStatus, propId).run()
    }
    return c.redirect('/portal')
  })

  // Portal Delete Property (Strict Ownership Check)
  app.post('/portal/properties/:id/delete', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)
    const propId = parseInt(c.req.param('id') || '0', 10)
    await db
      .prepare(`DELETE FROM properties WHERE id = ? AND (owner_user_id = ? OR (agent_id IS NOT NULL AND agent_id = ?))`)
      .bind(propId, user.id, user.agent_id || -1)
      .run()
    return c.redirect('/portal?deleted=1')
  })

  // Portal Update Enquiry Status (Strict Ownership Check)
  app.post('/portal/enquiries/:id/status', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)
    const inqId = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const nextStatus = deps.firstStr(body.status).trim()
    if (!['new', 'contacted', 'closed'].includes(nextStatus)) return c.redirect('/portal?tab=enquiries')

    const row = await db
      .prepare(
        `SELECT i.id FROM inquiries i LEFT JOIN properties p ON p.id = i.property_id
         WHERE i.id = ? AND (i.assigned_agent_id = ? OR p.owner_user_id = ? OR p.agent_id = ?)`
      )
      .bind(inqId, user.agent_id || -1, user.id, user.agent_id || -1)
      .first()
    if (row) {
      await db.prepare(`UPDATE inquiries SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(nextStatus, inqId).run()
    }
    return c.redirect('/portal?tab=enquiries')
  })

  // Portal Plans & Featured Promotion Requests
  app.get('/portal/plans', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const promoteId = parseInt(c.req.query('promote') || '0', 10)
    const okMsg = c.req.query('ok') === '1' ? 'Plan / promotion request recorded!' : ''
    const plans = ((await db.prepare(`SELECT * FROM marketplace_plans WHERE is_active = 1 ORDER BY sort_order ASC`).all()).results || []) as any[]
    const listings = ((await db.prepare(`SELECT id, title, listing_id FROM properties WHERE owner_user_id = ? OR agent_id = ?`).bind(user.id, user.agent_id || -1).all()).results || []) as any[]
    const subs = ((await db.prepare(`SELECT * FROM user_subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25`).bind(user.id).all()).results || []) as any[]
    return c.html(portalPlansPage(deps, user, plans, listings, subs, promoteId, { ok: okMsg }, settings))
  })

  app.post('/portal/plans/subscribe', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)

    const body = await c.req.parseBody()
    const planSlug = deps.firstStr(body.plan_slug).trim()
    const propIdRaw = parseInt(deps.firstStr(body.property_id) || '0', 10)
    const payRef = deps.firstStr(body.payment_reference).trim()

    const plan = (await db.prepare(`SELECT * FROM marketplace_plans WHERE slug = ? AND is_active = 1`).bind(planSlug).first()) as any
    if (!plan) return c.redirect('/portal/plans')

    let targetListingId = ''
    let validPropId: number | null = null
    if (propIdRaw) {
      const owned = (await db
        .prepare(`SELECT id, listing_id FROM properties WHERE id = ? AND (owner_user_id = ? OR agent_id = ?)`)
        .bind(propIdRaw, user.id, user.agent_id || -1)
        .first()) as any
      if (owned) {
        validPropId = owned.id
        targetListingId = owned.listing_id
      }
    }

    const isFree = Number(plan.price_ngn || 0) === 0
    const subStatus = isFree ? 'active' : 'pending'
    await db
      .prepare(
        `INSERT INTO user_subscriptions (user_id, plan_id, plan_slug, property_id, listing_id, status, payment_reference, amount_paid, currency)
         VALUES (?,?,?,?,?,?,?,?,?)`
      )
      .bind(user.id, plan.id, plan.slug, validPropId, targetListingId, subStatus, payRef, Number(plan.price_ngn || 0), 'NGN')
      .run()

    if (isFree) {
      await db.prepare(`UPDATE users SET plan_slug = ?, subscription_status = 'free' WHERE id = ?`).bind(plan.slug, user.id).run()
    }
    return c.redirect('/portal/plans?ok=1')
  })

  // Portal Profile Settings
  app.get('/portal/profile', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const ok = c.req.query('saved') === '1' ? 'Profile updated.' : ''
    return c.html(portalProfilePage(deps, user, { ok }, settings))
  })

  app.post('/portal/profile', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)

    const body = await c.req.parseBody()
    const name = deps.firstStr(body.name).trim() || user.name
    const accountTypeRaw = deps.firstStr(body.account_type).trim()
    const accountType = ['owner', 'agent', 'developer'].includes(accountTypeRaw) ? accountTypeRaw : user.account_type || 'owner'
    const phone = deps.firstStr(body.phone).trim()
    const whatsapp = deps.firstStr(body.whatsapp).trim() || phone
    const companyName = deps.firstStr(body.company_name).trim()
    const specialization = deps.firstStr(body.specialization).trim()
    const country = deps.firstStr(body.country).trim() || 'Nigeria'
    const city = deps.firstStr(body.city).trim()
    const licenseNumber = deps.firstStr(body.license_number).trim()
    const yearsExp = parseInt(deps.firstStr(body.years_experience), 10) || 0
    const bio = deps.firstStr(body.bio).trim()

    let photoUrl = user.profile_photo || ''
    const file = body['profile_photo_file'] as any
    if (file && typeof file !== 'string' && file.size > 0) {
      const saved = await deps.saveImageToMediaUploads(db, file, {
        uploaderType: accountType,
        fallbackName: `avatar-${user.id}`,
      })
      if (saved.ok) photoUrl = saved.url
    }

    await db
      .prepare(
        `UPDATE users SET name=?, role=?, account_type=?, phone=?, whatsapp=?, company_name=?, specialization=?, country=?, city=?, license_number=?, years_experience=?, bio=?, profile_photo=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
      )
      .bind(name, accountType, accountType, phone, whatsapp, companyName, specialization, country, city, licenseNumber, yearsExp, bio, photoUrl, user.id)
      .run()
    await syncUserToAgentProfile(db, user.id)
    return c.redirect('/portal/profile?saved=1')
  })

  // Portal ID & Business Verification
  app.get('/portal/verify', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    const settings = await deps.getSiteSettings(db)
    const ok = c.req.query('submitted') === '1' ? 'ID verification document submitted and queued for PureCrest Admin review.' : ''
    const err = c.req.query('err') || ''
    return c.html(portalVerifyIdPage(deps, user, { ok, err }, settings))
  })

  app.post('/portal/verify', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const user = await getPortalSessionUser(c)
    if (!user) return c.redirect('/portal/login')
    if (!verifySameOrigin(c)) return c.text('Forbidden', 403)
    const settings = await deps.getSiteSettings(db)

    const body = await c.req.parseBody()
    const idDocType = deps.firstStr(body.id_doc_type).trim()
    const idDocNumber = deps.firstStr(body.id_doc_number).trim()
    const licenseNumber = deps.firstStr(body.license_number).trim() || user.license_number || ''
    if (!idDocType || !idDocNumber) {
      return c.html(portalVerifyIdPage(deps, user, { err: 'Document type and ID/registration number are required.' }, settings), 400)
    }

    let idDocUrl = user.id_doc_url || ''
    const file = body['id_doc_file'] as any
    if (file && typeof file !== 'string' && file.size > 0) {
      const saved = await deps.saveImageToMediaUploads(db, file, {
        uploaderType: 'partner_id_doc',
        fallbackName: `id-doc-${user.id}`,
      })
      if (!saved.ok) {
        return c.html(portalVerifyIdPage(deps, user, { err: saved.error }, settings), 400)
      }
      await db.prepare(`UPDATE media_uploads SET uploader_id = ? WHERE id = ?`).bind(user.id, saved.mediaId).run().catch(() => {})
      idDocUrl = `/portal/id-doc/${user.id}?m=${saved.mediaId}`
    }

    if (!idDocUrl) {
      return c.html(portalVerifyIdPage(deps, user, { err: 'Please upload an image of your ID or corporate registration document.' }, settings), 400)
    }

    await db
      .prepare(
        `UPDATE users SET id_doc_type=?, id_doc_number=?, id_doc_url=?, license_number=?, verification_status='pending', verification_note='', verification_submitted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?`
      )
      .bind(idDocType, idDocNumber, idDocUrl, licenseNumber, user.id)
      .run()
    await syncUserToAgentProfile(db, user.id)
    return c.redirect('/portal/verify?submitted=1')
  })

  // Private ID Document Streaming (Strictly owner or Admin only)
  app.get('/portal/id-doc/:userId', async (c) => {
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const targetUserId = parseInt(c.req.param('userId') || '0', 10)
    if (!targetUserId) return c.text('Not found', 404)

    const isAdmin = deps.hasAdminCookie(c)
    const portalUser = isAdmin ? null : await getPortalSessionUser(c)
    if (!isAdmin && (!portalUser || Number(portalUser.id) !== targetUserId)) {
      return c.text('Forbidden', 403)
    }

    const u = (await db.prepare(`SELECT id_doc_url FROM users WHERE id = ?`).bind(targetUserId).first()) as any
    if (!u || !u.id_doc_url) return c.text('Document not found', 404)

    let mediaId = parseInt(c.req.query('m') || '0', 10)
    if (!mediaId) {
      const mMatch = String(u.id_doc_url).match(/[?&]m=(\d+)/)
      if (mMatch) mediaId = parseInt(mMatch[1], 10)
    }
    if (!mediaId) return c.text('Document not found', 404)

    const row = (await db
      .prepare(`SELECT mime_type, image_blob, file_url FROM media_uploads WHERE id = ? AND uploader_type = 'partner_id_doc'`)
      .bind(mediaId)
      .first()) as any
    if (!row) return c.text('Document not found', 404)

    const mime = row.mime_type || 'image/jpeg'
    if (row.image_blob) {
      const raw = row.image_blob
      const bytes = raw instanceof Uint8Array ? raw : ArrayBuffer.isView(raw) ? new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null
      if (bytes && bytes.byteLength > 0) {
        return new Response(bytes as unknown as BodyInit, { status: 200, headers: { 'Content-Type': mime, 'Cache-Control': 'private, no-store' } })
      }
    }
    if (typeof row.file_url === 'string' && row.file_url.startsWith('data:')) {
      const b64 = row.file_url.split(',')[1] || ''
      const binStr = atob(b64)
      const bytes = new Uint8Array(binStr.length)
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i)
      return new Response(bytes, { status: 200, headers: { 'Content-Type': mime, 'Cache-Control': 'private, no-store' } })
    }
    return c.text('Document unavailable', 404)
  })

  // ============================================================
  // ADMIN MARKETPLACE MODERATION, USERS & PLANS ROUTES
  // ============================================================
  app.get('/admin/marketplace', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const tab = (c.req.query('tab') || 'listings').trim()
    const statusFilter = (c.req.query('status') || 'pending').trim()

    let listings: any[] = []
    let submissions: any[] = []
    let users: any[] = []
    let plans: any[] = []
    let subscriptions: any[] = []

    try {
      const where = statusFilter === 'all' ? '' : `WHERE p.status = ?`
      const stmt = statusFilter === 'all'
        ? db.prepare(`SELECT p.*, u.name as owner_name FROM properties p LEFT JOIN users u ON u.id = p.owner_user_id ORDER BY p.created_at DESC LIMIT 100`)
        : db.prepare(`SELECT p.*, u.name as owner_name FROM properties p LEFT JOIN users u ON u.id = p.owner_user_id ${where} ORDER BY p.created_at DESC LIMIT 100`).bind(statusFilter)
      listings = ((await stmt.all()).results || []) as any[]

      submissions = ((await db.prepare(`SELECT * FROM property_submissions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 30`).all()).results || []) as any[]
      users = ((await db.prepare(`SELECT * FROM users ORDER BY created_at DESC LIMIT 100`).all()).results || []) as any[]
      plans = ((await db.prepare(`SELECT * FROM marketplace_plans ORDER BY sort_order ASC`).all()).results || []) as any[]
      subscriptions = ((
        await db
          .prepare(
            `SELECT s.*, u.name as user_name FROM user_subscriptions s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 100`
          )
          .all()
      ).results || []) as any[]
    } catch {}

    return c.html(adminMarketplacePage(deps, { tab, statusFilter, listings, submissions, users, plans, subscriptions }))
  })

  app.post('/admin/marketplace/properties/:id/approve', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    await db
      .prepare(`UPDATE properties SET status = 'active', is_verified = 1, rejection_reason = '', approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .bind(id)
      .run()
    return c.redirect('/admin/marketplace?tab=listings&status=pending')
  })

  app.post('/admin/marketplace/properties/:id/reject', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const reason = deps.firstStr(body.reason).trim() || 'Listing details need revision before publication.'
    await db
      .prepare(`UPDATE properties SET status = 'rejected', rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .bind(reason, id)
      .run()
    return c.redirect('/admin/marketplace?tab=listings&status=pending')
  })

  app.post('/admin/marketplace/properties/:id/toggle-verified', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    const id = parseInt(c.req.param('id') || '0', 10)
    const prop = (await db.prepare(`SELECT is_verified FROM properties WHERE id = ?`).bind(id).first()) as any
    await db.prepare(`UPDATE properties SET is_verified = ? WHERE id = ?`).bind(prop?.is_verified ? 0 : 1, id).run()
    return c.redirect('/admin/marketplace?tab=listings&status=all')
  })

  app.post('/admin/marketplace/properties/:id/toggle-featured', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    const id = parseInt(c.req.param('id') || '0', 10)
    const prop = (await db.prepare(`SELECT is_featured FROM properties WHERE id = ?`).bind(id).first()) as any
    await db.prepare(`UPDATE properties SET is_featured = ? WHERE id = ?`).bind(prop?.is_featured ? 0 : 1, id).run()
    return c.redirect('/admin/marketplace?tab=listings&status=all')
  })

  app.post('/admin/marketplace/properties/:id/delete', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    const id = parseInt(c.req.param('id') || '0', 10)
    await db.prepare(`DELETE FROM properties WHERE id = ?`).bind(id).run()
    return c.redirect('/admin/marketplace?tab=listings&status=all')
  })

  app.post('/admin/marketplace/users/:id/verify', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const user = (await db.prepare(`SELECT is_verified FROM users WHERE id = ?`).bind(id).first()) as any
    const nextVal = user?.is_verified ? 0 : 1
    const nextStatus = nextVal ? 'verified' : 'unverified'
    await db
      .prepare(`UPDATE users SET is_verified = ?, verification_status = ?, verification_note = '' WHERE id = ?`)
      .bind(nextVal, nextStatus, id)
      .run()
    await syncUserToAgentProfile(db, id)
    return c.redirect('/admin/marketplace?tab=users')
  })

  app.post('/admin/marketplace/users/:id/reject-id', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const reason = deps.firstStr(body.reason).trim() || 'Submitted ID image could not be verified. Please upload a clearer document.'
    await db
      .prepare(`UPDATE users SET is_verified = 0, verification_status = 'rejected', verification_note = ? WHERE id = ?`)
      .bind(reason, id)
      .run()
    await syncUserToAgentProfile(db, id)
    return c.redirect('/admin/marketplace?tab=users')
  })

  app.post('/admin/marketplace/users/:id/status', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const rawSt = deps.firstStr(body.status).trim()
    const st = rawSt === 'suspended' ? 'suspended' : rawSt === 'inactive' ? 'inactive' : 'active'
    await db.prepare(`UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(st, id).run()
    await syncUserToAgentProfile(db, id)
    return c.redirect('/admin/marketplace?tab=users')
  })

  app.post('/admin/marketplace/users/:id/delete', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const u = (await db.prepare(`SELECT id, agent_id FROM users WHERE id = ?`).bind(id).first()) as any
    if (u) {
      await db.prepare(`UPDATE properties SET owner_user_id = NULL WHERE owner_user_id = ?`).bind(id).run().catch(() => {})
      if (u.agent_id) {
        await db.prepare(`UPDATE properties SET agent_id = NULL WHERE agent_id = ?`).bind(u.agent_id).run().catch(() => {})
        await db.prepare(`UPDATE inquiries SET assigned_agent_id = NULL WHERE assigned_agent_id = ?`).bind(u.agent_id).run().catch(() => {})
        await db.prepare(`DELETE FROM agents WHERE id = ?`).bind(u.agent_id).run().catch(() => {})
      }
      await db.prepare(`DELETE FROM agents WHERE user_id = ?`).bind(id).run().catch(() => {})
      await db.prepare(`DELETE FROM user_subscriptions WHERE user_id = ?`).bind(id).run().catch(() => {})
      await db.prepare(`DELETE FROM users WHERE id = ?`).bind(id).run().catch(() => {})
    }
    return c.redirect('/admin/marketplace?tab=users')
  })

  // ============================================================
  // ADMIN AGENTS MANAGEMENT ROUTES (/admin/agents)
  // ============================================================
  app.get('/admin/agents', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const statusFilter = (c.req.query('status') || 'all').trim()
    const searchQ = (c.req.query('q') || '').trim()

    let where = `WHERE 1=1`
    const params: any[] = []
    if (['active', 'inactive', 'suspended'].includes(statusFilter)) {
      where += ` AND COALESCE(a.status, 'active') = ?`
      params.push(statusFilter)
    }
    if (searchQ) {
      where += ` AND (a.name LIKE ? OR a.email LIKE ? OR a.agency_name LIKE ? OR a.city LIKE ? OR a.country LIKE ?)`
      params.push(`%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`, `%${searchQ}%`)
    }

    let agents: any[] = []
    const counts = { total: 0, active: 0, inactive: 0, suspended: 0 }
    try {
      const listRes = await db
        .prepare(
          `SELECT a.*, u.verification_status, u.id_doc_url, u.plan_slug,
                  (SELECT COUNT(*) FROM properties p WHERE p.agent_id = a.id) as listings_total
           FROM agents a
           LEFT JOIN users u ON u.id = a.user_id
           ${where}
           ORDER BY a.created_at DESC LIMIT 200`
        )
        .bind(...params)
        .all()
      agents = (listRes.results || []) as any[]

      const summary = (await db
        .prepare(
          `SELECT COUNT(*) as total,
                  SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) as active_cnt,
                  SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) as inactive_cnt,
                  SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended_cnt
           FROM agents`
        )
        .first()) as any
      if (summary) {
        counts.total = Number(summary.total || 0)
        counts.active = Number(summary.active_cnt || 0)
        counts.inactive = Number(summary.inactive_cnt || 0)
        counts.suspended = Number(summary.suspended_cnt || 0)
      }
    } catch {}

    return c.html(adminAgentsPage(deps, { agents, statusFilter, searchQ, counts }))
  })

  app.post('/admin/agents/:id/status', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const rawSt = deps.firstStr(body.status).trim()
    const st = rawSt === 'inactive' ? 'inactive' : rawSt === 'suspended' ? 'suspended' : 'active'
    const ret = deps.firstStr(body.return_to).trim()
    const redirectTarget = ret.startsWith('/admin/') && !ret.startsWith('//') ? ret : '/admin/agents'

    const agent = (await db.prepare(`SELECT id, user_id FROM agents WHERE id = ?`).bind(id).first()) as any
    if (agent) {
      await db.prepare(`UPDATE agents SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(st, id).run()
      if (agent.user_id) {
        await db.prepare(`UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(st, agent.user_id).run().catch(() => {})
      }
    }
    return c.redirect(redirectTarget)
  })

  app.post('/admin/agents/:id/verify', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody().catch(() => ({} as any))
    const ret = deps.firstStr(body?.return_to).trim()
    const redirectTarget = ret.startsWith('/admin/') && !ret.startsWith('//') ? ret : '/admin/agents'

    const agent = (await db.prepare(`SELECT id, user_id, is_verified FROM agents WHERE id = ?`).bind(id).first()) as any
    if (agent) {
      const nextVal = agent.is_verified ? 0 : 1
      const nextVStatus = nextVal ? 'verified' : 'unverified'
      await db.prepare(`UPDATE agents SET is_verified = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).bind(nextVal, id).run()
      if (agent.user_id) {
        await db
          .prepare(`UPDATE users SET is_verified = ?, verification_status = ?, verification_note = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
          .bind(nextVal, nextVStatus, agent.user_id)
          .run()
          .catch(() => {})
      }
    }
    return c.redirect(redirectTarget)
  })

  app.post('/admin/agents/:id/delete', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody().catch(() => ({} as any))
    const ret = deps.firstStr(body?.return_to).trim()
    const redirectTarget = ret.startsWith('/admin/') && !ret.startsWith('//') ? ret : '/admin/agents'

    const agent = (await db.prepare(`SELECT id, user_id FROM agents WHERE id = ?`).bind(id).first()) as any
    if (agent) {
      await db.prepare(`UPDATE properties SET agent_id = NULL WHERE agent_id = ?`).bind(id).run().catch(() => {})
      await db.prepare(`UPDATE inquiries SET assigned_agent_id = NULL WHERE assigned_agent_id = ?`).bind(id).run().catch(() => {})
      if (agent.user_id) {
        await db.prepare(`UPDATE properties SET owner_user_id = NULL WHERE owner_user_id = ?`).bind(agent.user_id).run().catch(() => {})
        await db.prepare(`DELETE FROM user_subscriptions WHERE user_id = ?`).bind(agent.user_id).run().catch(() => {})
        await db.prepare(`DELETE FROM users WHERE id = ?`).bind(agent.user_id).run().catch(() => {})
      }
      await db.prepare(`DELETE FROM agents WHERE id = ?`).bind(id).run().catch(() => {})
    }
    return c.redirect(redirectTarget)
  })

  app.post('/admin/marketplace/users/:id/plan', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const planSlug = deps.firstStr(body.plan_slug).trim() || 'free-listing'
    await db.prepare(`UPDATE users SET plan_slug = ?, subscription_status = 'active' WHERE id = ?`).bind(planSlug, id).run()
    return c.redirect('/admin/marketplace?tab=users')
  })

  app.post('/admin/marketplace/subscriptions/:id/approve', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const sub = (await db.prepare(`SELECT * FROM user_subscriptions WHERE id = ?`).bind(id).first()) as any
    if (sub) {
      await db
        .prepare(`UPDATE user_subscriptions SET status = 'active', starts_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
        .bind(id)
        .run()
      if (sub.property_id) {
        await db.prepare(`UPDATE properties SET is_featured = 1, is_promoted = 1, plan_slug = ? WHERE id = ?`).bind(sub.plan_slug, sub.property_id).run()
      }
      if (sub.user_id && sub.plan_slug !== 'featured-boost') {
        await db.prepare(`UPDATE users SET plan_slug = ?, subscription_status = 'active' WHERE id = ?`).bind(sub.plan_slug, sub.user_id).run()
      }
    }
    return c.redirect('/admin/marketplace?tab=plans')
  })

  app.post('/admin/marketplace/plans/:id/save', async (c) => {
    if (!deps.hasAdminCookie(c)) return c.redirect('/admin/login')
    const db = c.env.DB
    await ensureMarketplaceSchema(db)
    const id = parseInt(c.req.param('id') || '0', 10)
    const body = await c.req.parseBody()
    const priceNgn = parseFloat(deps.firstStr(body.price_ngn)) || 0
    const priceUsd = parseFloat(deps.firstStr(body.price_usd)) || 0
    const durationDays = parseInt(deps.firstStr(body.duration_days), 10) || 30
    const isActive = deps.firstStr(body.is_active) ? 1 : 0
    await db
      .prepare(`UPDATE marketplace_plans SET price_ngn = ?, price_usd = ?, duration_days = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .bind(priceNgn, priceUsd, durationDays, isActive, id)
      .run()
    return c.redirect('/admin/marketplace?tab=plans')
  })
}
