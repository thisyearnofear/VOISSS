CREATE TABLE IF NOT EXISTS voisss_license_receipts (
  receipt_id TEXT PRIMARY KEY,
  voice_id TEXT NOT NULL,
  requested_voice_id TEXT,
  licensee_address TEXT,
  agent_id TEXT,
  payment_method TEXT,
  cost_units TEXT,
  payment_nonce TEXT,
  recording_id TEXT,
  manifest_hash TEXT,
  receipt_hash TEXT,
  receipt_json TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS voisss_license_receipts_voice_idx ON voisss_license_receipts (voice_id);
CREATE INDEX IF NOT EXISTS voisss_license_receipts_requested_voice_idx ON voisss_license_receipts (requested_voice_id);
CREATE INDEX IF NOT EXISTS voisss_license_receipts_licensee_idx ON voisss_license_receipts (licensee_address);
CREATE INDEX IF NOT EXISTS voisss_license_receipts_payment_nonce_idx ON voisss_license_receipts (payment_nonce);
CREATE INDEX IF NOT EXISTS voisss_license_receipts_created_idx ON voisss_license_receipts (created_at);
