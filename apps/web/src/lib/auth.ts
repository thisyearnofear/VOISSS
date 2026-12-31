/**
 * Minimal stateless auth following Core Principles
 * - No database, no sessions
 * - Single source of truth for auth logic
 * - Clean, modular, reusable
 */

import { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';
import { createHmac, timingSafeEqual } from 'crypto';
import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';

function authSecret(): string {
  const configured = process.env.AUTH_JWT_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_JWT_SECRET must be configured in production');
  }
  return 'VOISSS_DEV_SECRET_DO_NOT_USE_IN_PROD';
}

function nonceSecret(): string {
  const configured = process.env.AUTH_NONCE_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_NONCE_SECRET must be configured in production');
  }
  return 'VOISSS_NONCE_SECRET_DEV';
}

// JWT payload for authenticated user
export interface AuthUser {
  address: string;           // Universal Base Account address
  subAccount?: string;       // Sub account address (optional)
  iat: number;              // Issued at
  exp: number;              // Expires at
}

// Generate a sealed nonce (stateless, no DB needed). The value is hex-only so
// it remains acceptable to Sign-In-with-Ethereum wallet implementations.
export function generateNonce(): string {
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5 min expiry
  const payload = `${nonce}${expiresAt.toString(16).padStart(8, '0')}`;
  const signature = createHmac('sha256', nonceSecret()).update(payload).digest('hex');
  return `${payload}${signature}`;
}

// Verify sealed nonce. Returns the random nonce portion when valid.
export function verifyNonce(sealedNonce: string): string {
  try {
    if (!/^[0-9a-f]{104}$/.test(sealedNonce)) throw new Error('bad format');
    const payload = sealedNonce.slice(0, 40);
    const signature = sealedNonce.slice(40);
    const expected = createHmac('sha256', nonceSecret()).update(payload).digest('hex');
    const actualBuffer = Buffer.from(signature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
      throw new Error('bad signature');
    }
    const expiresAt = Number.parseInt(payload.slice(32, 40), 16);
    if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
      throw new Error('expired');
    }
    return payload.slice(0, 32);
  } catch {
    throw new Error('Invalid or expired nonce');
  }
}

// Build the message to sign (EIP-191) - UNUSED: Base Account handles message generation
// Kept for potential future use with custom auth flows
export function buildSignInMessage(params: {
  address: string;
  nonce: string;
  chainId: number;
  domain: string;
}): string {
  const issuedAt = new Date().toISOString();
  return `VOISSS Sign In

I am signing in to VOISSS

Address: ${params.address}
Domain: ${params.domain}
Chain ID: ${params.chainId}
Nonce: ${params.nonce}
Issued At: ${issuedAt}`;
}


export function assertAuthMessageBinding(params: {
  message: string;
  nonce: string;
  expectedDomains: string[];
}): void {
  verifyNonce(params.nonce);
  if (!params.message.includes(params.nonce)) {
    throw new Error('Message does not contain nonce');
  }

  // Domain and chain binding matter: without them a signature captured for a
  // lookalike/phishing surface could be replayed here while the nonce is valid.
  // Multiple first-party domains are accepted because the production proxy
  // chain (browser Host vs upstream worker Host) can legitimately differ.
  const firstLine = params.message.split('\n', 1)[0]?.toLowerCase() || '';
  const lowerMessage = params.message.toLowerCase();
  const domainMatches = params.expectedDomains.some((raw) => {
    const expectedDomain = raw.toLowerCase();
    return firstLine.startsWith(`${expectedDomain} wants you to sign in with your ethereum account:`)
      || lowerMessage.includes(`domain: ${expectedDomain}`);
  });
  if (!domainMatches) {
    throw new Error('Message domain does not match this deployment');
  }
  if (!lowerMessage.includes(`chain id: ${base.id}`)) {
    throw new Error(`Message must specify Chain ID: ${base.id}`);
  }
}

// Verify signature and create session JWT
export async function verifySignatureAndCreateSession(params: {
  address: string;
  subAccount?: string;
  message: string;
  signature: string;
  nonce: string;
  expectedDomains: string[];
}): Promise<string> {
  assertAuthMessageBinding({
    message: params.message,
    nonce: params.nonce,
    expectedDomains: params.expectedDomains,
  });

  // 2. Verify signature using viem public client (supports Smart Accounts + EOA)
  const publicClient = createPublicClient({
    chain: base,
    transport: http(),
  });

  const isValid = await publicClient.verifyMessage({
    address: params.address as `0x${string}`,
    message: params.message,
    signature: params.signature as `0x${string}`,
  });

  if (!isValid) {
    throw new Error('Signature verification failed');
  }

  // 3. Create session JWT (1 hour expiry)
  const now = Math.floor(Date.now() / 1000);
  const sessionJwt = jwt.sign(
    {
      address: params.address,
      subAccount: params.subAccount,
      iat: now,
      exp: now + 3600, // 1 hour
    } as AuthUser,
    authSecret()
  );

  return sessionJwt;
}

// Verify session JWT and return user
export function verifySession(token: string): AuthUser {
  try {
    return jwt.verify(token, authSecret()) as AuthUser;
  } catch {
    throw new Error('Invalid or expired session');
  }
}

// Middleware helper for Next.js API routes
export function requireAuth(request: NextRequest): AuthUser {
  // Check cookie first (web)
  const cookieToken = request.cookies.get('voisss_session')?.value;
  
  // Check Authorization header (mobile/other clients)
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') 
    ? authHeader.slice(7) 
    : null;

  const token = cookieToken || bearerToken;
  
  if (!token) {
    throw new Error('No authentication token');
  }

  return verifySession(token);
}

// Express middleware for Hetzner backend
export function expressAuthMiddleware() {
  return (req: any, res: any, next: any) => {
    const authHeader = req.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') 
      ? authHeader.slice(7) 
      : null;

    if (!token) {
      return res.status(401).json({ error: 'Missing authentication token' });
    }

    try {
      req.user = verifySession(token);
      next();
    } catch (error) {
      return res.status(401).json({ 
        error: 'Invalid or expired token',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };
}
