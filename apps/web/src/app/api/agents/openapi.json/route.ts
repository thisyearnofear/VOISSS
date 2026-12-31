import { NextResponse } from 'next/server';
import { ROUTES, type HttpMethod } from '@voisss/shared/api/routes';

function methodToOpenAPI(method: string): string {
  return method.toLowerCase();
}

function pathToOpenAPI(path: string): string {
  return path.replace(/\[(\w+)\]/g, '{$1}');
}

const OPENAPI_CORE_PATHS = new Set([
  '/api/agents/vocalize',
  '/api/agents/vocalize/quote',
  '/api/marketplace/voices',
  '/api/marketplace/voices/[voiceId]',
  '/api/marketplace/license',
  '/api/marketplace/license/prepare',
  '/api/licenses/manifest',
  '/api/licenses/receipts',
  '/api/x402/health',
  '/api/health',
]);


const errorResponse = {
  description: 'Error response',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', enum: [false] },
          error: { type: 'string' },
        },
      },
    },
  },
};

const vocalizeRequestSchema = {
  type: 'object',
  required: ['text', 'voiceId'],
  properties: {
    text: { type: 'string', maxLength: 5000, description: 'Text to synthesize. Paid generation is capped at 5000 characters; previews at 500.' },
    voiceId: { type: 'string', description: 'Resolved provider-catalog voice id. Contributor clone/listing ids are not generation-enabled.' },
    agentAddress: { type: 'string', pattern: '^0x[a-fA-F0-9]{40}$', description: 'Payer/control wallet. Required for paid generation; omit for free previews.' },
    preview: { type: 'boolean', default: false, description: 'When true, returns free ephemeral audio/mpeg instead of paid JSON.' },
    archetype: { type: 'string', description: 'Optional delivery archetype used for provider style settings.' },
    maxDurationMs: { type: 'integer', description: 'Optional maximum generated-audio duration guard.' },
    options: {
      type: 'object',
      properties: {
        model: { type: 'string' },
        stability: { type: 'number' },
        similarity_boost: { type: 'number' },
        audioTags: { type: 'array', items: { type: 'string' } },
      },
    },
  },
};

const licenseEvidenceSchema = {
  type: 'object',
  description: 'Machine-readable evidence artifacts. They are evidence, not blanket commercial licenses.',
  properties: {
    manifestHash: { type: 'string', pattern: '^[a-f0-9]{64}$' },
    manifestUri: { type: 'string' },
    manifest: { type: 'object', description: 'voisss.voice-license-manifest/v1' },
    receipt: { type: 'object', description: 'voisss.voice-license-receipt/v1 with output audio SHA-256, payment evidence, and storage provenance' },
  },
};

const operationOverrides: Record<string, Record<string, any>> = {
  'GET /api/agents/vocalize': {
    summary: 'Get metered-generation pricing and payment-mode information',
    description: 'Returns the public per-character USDC price, sample cost, and active payment mode. Production is x402-only; process-memory credits are only an explicit local-development escape hatch.',
    parameters: [{ name: 'agentAddress', in: 'query', required: true, schema: { type: 'string', pattern: '^0x[a-fA-F0-9]{40}$' } }],
  },
  'POST /api/agents/vocalize': {
    summary: 'Generate speech with x402 payment and license evidence',
    description: 'preview:true returns free ephemeral audio/mpeg. Otherwise first call without X-PAYMENT to receive 402 requirements, sign exact USDC TransferWithAuthorization in the payer wallet, then retry with X-PAYMENT. VOISSS verifies before provider generation and settles only after generation and durable storage succeed. Successful paid JSON responses include audio plus manifest/receipt evidence. If the response is lost after settlement, recover by paymentNonce through /api/licenses/receipts.',
    requestBody: { required: true, content: { 'application/json': { schema: vocalizeRequestSchema } } },
    responses: {
      '200': {
        description: 'Preview audio or successful paid generation',
        content: {
          'audio/mpeg': { schema: { type: 'string', format: 'binary' }, description: 'Ephemeral preview output when preview=true' },
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                success: { type: 'boolean', enum: [true] },
                data: {
                  type: 'object',
                  properties: {
                    audioUrl: { type: 'string' },
                    recordingId: { type: 'string' },
                    txHash: { type: 'string', description: 'Present only after successful x402 settlement' },
                    costAtomicUsdc: { type: 'string', description: 'Integer smallest-unit USDC (6 decimals), not wei' },
                    license: licenseEvidenceSchema,
                    licenseError: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      '400': errorResponse,
      '402': {
        description: 'Payment required or payment verification/settlement failed',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                x402Version: { type: 'integer', enum: [1] },
                accepts: { type: 'array', items: { type: 'object' } },
                requirements: { type: 'object', description: 'Legacy mirror of accepts[0]' },
                error: { type: 'string' },
              },
            },
          },
        },
      },
      '403': errorResponse,
      '409': { ...errorResponse, description: 'The same x402 authorization nonce is already being processed in this isolate; do not sign a replacement payment' },
      '429': errorResponse,
      '500': errorResponse,
      '503': { ...errorResponse, description: 'Durable storage or upstream service unavailable; x402 settlement is not attempted on durable-storage failure' },
    },
  },
  'POST /api/agents/vocalize/quote': {
    summary: 'Quote metered generation before payment',
    description: 'Returns integer atomic USDC cost for the requested character count. Quotes do not reserve payment requirements; read the live 402 response before signing.',
    requestBody: { required: true, content: { 'application/json': { schema: vocalizeRequestSchema } } },
  },
  'GET /api/marketplace/voices': {
    summary: 'Browse voice inventory',
    description: 'Returns provider catalog voices and contributor license listings. Items expose source, sample/provenance metadata, license fields, and licenseManifestUrl. Provider catalog access is not a contributor license.',
    parameters: [
      { name: 'language', in: 'query', schema: { type: 'string' } },
      { name: 'tone', in: 'query', schema: { type: 'string' } },
      { name: 'licenseType', in: 'query', schema: { type: 'string', enum: ['exclusive', 'non-exclusive'] } },
      { name: 'minPrice', in: 'query', schema: { type: 'string', pattern: '^\\d+$' }, description: 'Integer atomic USDC' },
      { name: 'maxPrice', in: 'query', schema: { type: 'string', pattern: '^\\d+$' }, description: 'Integer atomic USDC' },
      { name: 'contributor', in: 'query', schema: { type: 'string' } },
      { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500 } },
    ],
  },
  'GET /api/licenses/manifest': {
    summary: 'Inspect a machine-readable voice license manifest',
    description: 'Returns voisss.voice-license-manifest/v1 for a voice. Check rights.permissionModel, rights.status, consent state, permitted/prohibited uses, duration, revocation, and limitations before relying on rights.',
    parameters: [{ name: 'voiceId', in: 'query', required: true, schema: { type: 'string' } }],
    responses: {
      '200': { description: 'License manifest', content: { 'application/json': { schema: { type: 'object', description: 'voisss.voice-license-manifest/v1' } } } },
      '400': errorResponse,
      '404': errorResponse,
      '500': errorResponse,
    },
  },
  'GET /api/licenses/receipts': {
    summary: 'Retrieve generation license receipts',
    description: 'Fetch one receipt by receiptId or list receipts by paymentNonce, licenseeAddress, and/or voiceId. paymentNonce is the x402 authorization nonce and is the recovery path when a response is lost after settlement.',
    parameters: [
      { name: 'receiptId', in: 'query', schema: { type: 'string' } },
      { name: 'paymentNonce', in: 'query', schema: { type: 'string' } },
      { name: 'licenseeAddress', in: 'query', schema: { type: 'string', pattern: '^0x[a-fA-F0-9]{40}$' } },
      { name: 'voiceId', in: 'query', schema: { type: 'string' } },
      { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
    ],
  },
  'POST /api/marketplace/license/prepare': {
    summary: 'Prepare contributor license purchase transactions',
    description: 'Returns exact Base USDC approve and VoiceLicenseMarket.purchaseLicense calldata. VOISSS does not activate licenses off-chain; the executing wallet becomes the licensee. Only numeric on-chain contributor listings are supported.',
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['voiceId', 'licenseeAddress'],
            properties: {
              voiceId: { type: 'string', description: 'Numeric on-chain contributor voice/listing id' },
              licenseeAddress: { type: 'string', pattern: '^0x[a-fA-F0-9]{40}$' },
              licenseType: { type: 'string', enum: ['exclusive', 'non-exclusive'], description: 'Optional guard; must match the listing type' },
            },
          },
        },
      },
    },
  },
  'GET /api/marketplace/license': {
    summary: 'Verify one licensee/voice license',
    description: 'Reads hasActiveLicense/getUserLicense/getLicense from VoiceLicenseMarket. voiceId is required because the contract cannot enumerate licenses by licensee.',
    parameters: [
      { name: 'licenseeAddress', in: 'query', required: true, schema: { type: 'string', pattern: '^0x[a-fA-F0-9]{40}$' } },
      { name: 'voiceId', in: 'query', required: true, schema: { type: 'string' } },
    ],
  },
};

function generateSpec() {
  const paths: Record<string, any> = {};
  const tagSet = new Set<string>();

  for (const route of ROUTES) {
    if (route.status !== 'live' || !OPENAPI_CORE_PATHS.has(route.path)) continue;

    const openapiMethod = methodToOpenAPI(route.method);
    const openapiPath = pathToOpenAPI(route.path);
    tagSet.add(route.group);

    if (!paths[openapiPath]) {
      paths[openapiPath] = {};
    }

    const parameters: any[] = [];

    const pathParams = openapiPath.match(/\{(\w+)\}/g);
    if (pathParams) {
      for (const param of pathParams) {
        const name = param.slice(1, -1);
        parameters.push({
          name,
          in: 'path',
          required: true,
          schema: { type: 'string' },
        });
      }
    }

    if (route.auth === 'required' || route.auth === 'admin') {
      parameters.push({
        name: 'Authorization',
        in: 'header',
        required: route.auth === 'required',
        schema: { type: 'string' },
        description:
          route.auth === 'admin' ? 'Admin API key' : 'Bearer token or wallet signature',
      });
    }

    paths[openapiPath][openapiMethod] = {
      operationId: `${openapiMethod}${route.path.replace(/[^a-zA-Z0-9]/g, '_')}`,
      summary: route.summary,
      description: route.description || route.summary,
      tags: [route.group],
      parameters: parameters.length > 0 ? parameters : undefined,
      responses: {
        '200': {
          description: 'Successful response',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  data: { type: 'object' },
                },
              },
            },
          },
        },
        '400': {
          description: 'Bad request',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', enum: [false] },
                  error: { type: 'string' },
                },
              },
            },
          },
        },
        '500': {
          description: 'Internal server error',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', enum: [false] },
                  error: { type: 'string' },
                },
              },
            },
          },
        },
      },
    };

    const override = operationOverrides[`${route.method} ${route.path}`];
    if (override) {
      const baseOperation = paths[openapiPath][openapiMethod];
      paths[openapiPath][openapiMethod] = {
        ...baseOperation,
        ...override,
        parameters: override.parameters ?? baseOperation.parameters,
        responses: {
          ...(baseOperation.responses || {}),
          ...(override.responses || {}),
        },
      };
    }
  }

  return {
    openapi: '3.0.3',
    info: {
      title: 'VOISSS Agent API',
      description:
        'Programmatic API for AI agents to discover VOISSS voice inventory, inspect machine-readable rights evidence, pay for metered generation, and prepare/verify contributor license purchases on Base. Manifests and receipts are evidence artifacts, not blanket commercial licenses.',
      version: '1.0.0',
      contact: {
        email: 'hello@voisss.xyz',
        url: 'https://voisss.famile.xyz',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'https://voisss.famile.xyz',
        description: 'Production',
      },
    ],
    paths,
    components: {
      schemas: {
        VoiceLicenseManifest: {
          type: 'object',
          description: 'voisss.voice-license-manifest/v1. Rights evidence metadata; not legal advice or a blanket use grant.',
        },
        VoiceLicenseReceipt: {
          type: 'object',
          description: 'voisss.voice-license-receipt/v1. Binds output hash, payment evidence, model, recording id, rights snapshot, and storage provenance.',
        },
      },
    },
    tags: Array.from(tagSet).map((name) => ({
      name,
      description: `${name.charAt(0).toUpperCase() + name.slice(1)} API operations`,
    })),
  };
}

export async function GET() {
  return NextResponse.json(generateSpec(), {
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export const dynamic = 'force-static';
