import type { Pool } from 'pg';
import {
  VoiceLicenseReceiptSchema,
  type VoiceLicenseReceipt,
  finalizeVoiceLicenseReceiptStorage,
} from '@voisss/shared';

export type LicenseReceiptStorage = {
  status: 'durable' | 'ephemeral' | 'not_configured' | 'failed';
  backend?: 'd1' | 'postgres' | 'memory' | 'none';
  error?: string;
};

interface D1Result<T> {
  results?: T[];
}

interface D1Statement {
  run(): Promise<unknown>;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  bind(...values: unknown[]): D1Statement;
}

interface D1Like {
  prepare(sql: string): D1Statement;
}

interface ReceiptRow {
  receipt_json?: string;
}

const TABLE = 'voisss_license_receipts';
const MEMORY_RECEIPT_LIMIT = 500;
const memoryReceipts = new Map<string, VoiceLicenseReceipt>();

function setMemoryReceipt(receiptId: string, receipt: VoiceLicenseReceipt): void {
  if (memoryReceipts.has(receiptId)) memoryReceipts.delete(receiptId);
  while (memoryReceipts.size >= MEMORY_RECEIPT_LIMIT) {
    const oldest = memoryReceipts.keys().next().value;
    if (!oldest) break;
    memoryReceipts.delete(oldest);
  }
  memoryReceipts.set(receiptId, receipt);
}

const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS ${TABLE} (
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
)
`;

const INDEX_SQL = [
  `CREATE INDEX IF NOT EXISTS ${TABLE}_voice_idx ON ${TABLE} (voice_id)`,
  `CREATE INDEX IF NOT EXISTS ${TABLE}_requested_voice_idx ON ${TABLE} (requested_voice_id)`,
  `CREATE INDEX IF NOT EXISTS ${TABLE}_licensee_idx ON ${TABLE} (licensee_address)`,
  `CREATE INDEX IF NOT EXISTS ${TABLE}_payment_nonce_idx ON ${TABLE} (payment_nonce)`,
  `CREATE INDEX IF NOT EXISTS ${TABLE}_created_idx ON ${TABLE} (created_at)`,
];

let d1: D1Like | null | undefined;
let d1SchemaReady = false;
export async function getLicenseD1(): Promise<D1Like | null> {
  if (d1 !== undefined) return d1;
  try {
    const mod = (await import(
      /* webpackIgnore: true */ 'cloudflare:workers'
    )) as {
      env?: Record<string, unknown>;
    };
    d1 = (mod.env?.DB as D1Like | undefined) ?? null;
  } catch {
    d1 = null;
  }
  return d1;
}

let pool: Pool | null | undefined;
export async function getLicensePool(): Promise<Pool | null> {
  if (pool !== undefined) return pool;
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return (pool = null);
  try {
    const { Pool } = await import('pg');
    pool = new Pool({ connectionString: dbUrl, max: 5, idleTimeoutMillis: 30_000 });
    pool.on('error', (err) => console.error('[license-store] pool error:', err));
  } catch {
    pool = null;
  }
  return pool;
}

function isDuplicateColumnError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate column|already exists/i.test(message);
}

async function ensureD1Schema(db: D1Like): Promise<void> {
  if (d1SchemaReady) return;
  await db.prepare(CREATE_TABLE_SQL).run();
  try {
    await db.prepare(`ALTER TABLE ${TABLE} ADD COLUMN payment_nonce TEXT`).run();
  } catch (error) {
    if (!isDuplicateColumnError(error)) throw error;
  }
  for (const sql of INDEX_SQL) {
    await db.prepare(sql).run();
  }
  d1SchemaReady = true;
}

let pgSchemaReady = false;
async function ensurePostgresSchema(pg: Pool): Promise<void> {
  if (pgSchemaReady) return;
  await pg.query(CREATE_TABLE_SQL);
  try {
    await pg.query(`ALTER TABLE ${TABLE} ADD COLUMN payment_nonce TEXT`);
  } catch (error) {
    if (!isDuplicateColumnError(error)) throw error;
  }
  for (const sql of INDEX_SQL) {
    await pg.query(sql);
  }
  pgSchemaReady = true;
}

function receiptColumns(receipt: VoiceLicenseReceipt): unknown[] {
  return [
    receipt.receiptId,
    receipt.voice.id,
    receipt.voice.requestedVoiceId || null,
    receipt.licensee.address?.toLowerCase() || null,
    receipt.licensee.agentId || null,
    receipt.payment.method,
    receipt.payment.costUnits,
    receipt.payment.paymentNonce?.toLowerCase() || null,
    receipt.usage.recordingId,
    receipt.license.manifestHash,
    receipt.provenance.receiptHash || null,
    JSON.stringify(receipt),
    receipt.issuedAt,
  ];
}

function parseReceiptRow(row: ReceiptRow | null | undefined): VoiceLicenseReceipt | null {
  if (!row?.receipt_json) return null;
  try {
    const parsed = VoiceLicenseReceiptSchema.safeParse(JSON.parse(row.receipt_json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function saveLicenseReceipt(
  receipt: VoiceLicenseReceipt,
  receiptUri?: string
): Promise<LicenseReceiptStorage> {
  const errors: string[] = [];
  const db = await getLicenseD1();
  if (db) {
    try {
      await ensureD1Schema(db);
      const storage: LicenseReceiptStorage = { status: 'durable', backend: 'd1' };
      const storedReceipt = finalizeVoiceLicenseReceiptStorage(receipt, storage, receiptUri);
      await db.prepare(
        `INSERT INTO ${TABLE} (
          receipt_id, voice_id, requested_voice_id, licensee_address, agent_id, payment_method,
          cost_units, payment_nonce, recording_id, manifest_hash, receipt_hash, receipt_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(receipt_id) DO UPDATE SET
          receipt_json = excluded.receipt_json,
          receipt_hash = excluded.receipt_hash`
      ).bind(...receiptColumns(storedReceipt)).run();
      return storage;
    } catch (error) {
      console.warn('[license-store] d1 receipt write failed:', error);
      errors.push('d1 storage write failed');
    }
  }

  const pg = await getLicensePool();
  if (pg) {
    try {
      await ensurePostgresSchema(pg);
      const storage: LicenseReceiptStorage = { status: 'durable', backend: 'postgres' };
      const storedReceipt = finalizeVoiceLicenseReceiptStorage(receipt, storage, receiptUri);
      await pg.query(
        `INSERT INTO ${TABLE} (
          receipt_id, voice_id, requested_voice_id, licensee_address, agent_id, payment_method,
          cost_units, payment_nonce, recording_id, manifest_hash, receipt_hash, receipt_json, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT(receipt_id) DO UPDATE SET
          receipt_json = EXCLUDED.receipt_json,
          receipt_hash = EXCLUDED.receipt_hash`,
        receiptColumns(storedReceipt)
      );
      return storage;
    } catch (error) {
      console.warn('[license-store] postgres receipt write failed:', error);
      errors.push('postgres storage write failed');
    }
  }

  if (errors.length > 0) {
    const storage: LicenseReceiptStorage = {
      status: 'failed',
      backend: 'memory',
      error: errors.join('; '),
    };
    setMemoryReceipt(
      receipt.receiptId,
      finalizeVoiceLicenseReceiptStorage(receipt, storage, receiptUri)
    );
    return storage;
  }
  const storage: LicenseReceiptStorage = {
    status: db || pg ? 'failed' : 'ephemeral',
    backend: 'memory',
    error: db || pg ? errors.join('; ') : 'No D1 binding or DATABASE_URL configured; receipt kept only in process memory.',
  };
  setMemoryReceipt(
    receipt.receiptId,
    finalizeVoiceLicenseReceiptStorage(receipt, storage, receiptUri)
  );
  return storage;
}

export async function getLicenseReceipt(receiptId: string): Promise<VoiceLicenseReceipt | null> {
  const db = await getLicenseD1();
  if (db) {
    try {
      await ensureD1Schema(db);
      const row = await db.prepare(
        `SELECT receipt_json FROM ${TABLE} WHERE receipt_id = ?`
      ).bind(receiptId).first<ReceiptRow>();
      const receipt = parseReceiptRow(row);
      if (receipt) return receipt;
    } catch (error) {
      console.warn('[license-store] d1 receipt lookup failed:', error);
    }
  }

  const pg = await getLicensePool();
  if (pg) {
    try {
      await ensurePostgresSchema(pg);
      const result = await pg.query<ReceiptRow>(
        `SELECT receipt_json FROM ${TABLE} WHERE receipt_id = $1`,
        [receiptId]
      );
      const receipt = parseReceiptRow(result.rows[0]);
      if (receipt) return receipt;
    } catch (error) {
      console.warn('[license-store] postgres receipt lookup failed:', error);
    }
  }

  return memoryReceipts.get(receiptId) || null;
}

export async function listLicenseReceipts(options: {
  licenseeAddress?: string;
  voiceId?: string;
  paymentNonce?: string;
  limit?: number;
}): Promise<VoiceLicenseReceipt[]> {
  const limit = Math.min(Math.max(options.limit || 20, 1), 100);
  const clauses: string[] = [];
  const values: unknown[] = [];

  if (options.licenseeAddress) {
    clauses.push('licensee_address = ?');
    values.push(options.licenseeAddress.toLowerCase());
  }
  if (options.voiceId) {
    clauses.push('(voice_id = ? OR requested_voice_id = ?)');
    values.push(options.voiceId, options.voiceId);
  }
  if (options.paymentNonce) {
    clauses.push('payment_nonce = ?');
    values.push(options.paymentNonce.toLowerCase());
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const db = await getLicenseD1();
  if (db) {
    try {
      await ensureD1Schema(db);
      const result = await db.prepare(
        `SELECT receipt_json FROM ${TABLE} ${where} ORDER BY created_at DESC LIMIT ?`
      ).bind(...values, limit).all<ReceiptRow>();
      return (result.results || [])
        .map(parseReceiptRow)
        .filter((receipt): receipt is VoiceLicenseReceipt => !!receipt);
    } catch (error) {
      console.warn('[license-store] d1 receipt list failed:', error);
    }
  }

  const pg = await getLicensePool();
  if (pg) {
    try {
      await ensurePostgresSchema(pg);
      const pgClauses: string[] = [];
      const pgValues: unknown[] = [];
      if (options.licenseeAddress) {
        pgValues.push(options.licenseeAddress.toLowerCase());
        pgClauses.push(`licensee_address = $${pgValues.length}`);
      }
      if (options.voiceId) {
        pgValues.push(options.voiceId, options.voiceId);
        const voicePosition = pgValues.length - 1;
        pgClauses.push(`(voice_id = $${voicePosition} OR requested_voice_id = $${voicePosition + 1})`);
      }
      if (options.paymentNonce) {
        pgValues.push(options.paymentNonce.toLowerCase());
        pgClauses.push(`payment_nonce = $${pgValues.length}`);
      }
      pgValues.push(limit);
      const pgWhere = pgClauses.length > 0 ? `WHERE ${pgClauses.join(' AND ')}` : '';
      const result = await pg.query<ReceiptRow>(
        `SELECT receipt_json FROM ${TABLE} ${pgWhere} ORDER BY created_at DESC LIMIT $${pgValues.length}`,
        pgValues
      );
      return result.rows
        .map(parseReceiptRow)
        .filter((receipt): receipt is VoiceLicenseReceipt => !!receipt);
    } catch (error) {
      console.warn('[license-store] postgres receipt list failed:', error);
    }
  }

  return [...memoryReceipts.values()]
    .filter((receipt) => {
      if (
        options.licenseeAddress &&
        receipt.licensee.address?.toLowerCase() !== options.licenseeAddress.toLowerCase()
      ) return false;
      if (
        options.voiceId &&
        receipt.voice.id !== options.voiceId &&
        receipt.voice.requestedVoiceId !== options.voiceId &&
        receipt.voice.contractVoiceId !== options.voiceId
      ) return false;
      if (
        options.paymentNonce &&
        receipt.payment.paymentNonce?.toLowerCase() !== options.paymentNonce.toLowerCase()
      ) return false;
      return true;
    })
    .sort((a, b) => b.issuedAt - a.issuedAt)
    .slice(0, limit);
}

export function clearMemoryLicenseReceipts(): void {
  memoryReceipts.clear();
}
