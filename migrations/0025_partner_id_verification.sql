-- Migration 0025: Partner ID & Corporate Verification columns on users
ALTER TABLE users ADD COLUMN id_doc_type TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN id_doc_number TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN id_doc_url TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN verification_status TEXT DEFAULT 'unverified';
ALTER TABLE users ADD COLUMN verification_note TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN verification_submitted_at DATETIME;
