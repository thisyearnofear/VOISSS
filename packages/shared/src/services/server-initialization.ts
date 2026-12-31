/**
 * Server-side AI service initialization.
 *
 * Mission persistence/services are retired. This module now only initializes
 * inference-backed contributor analysis for API routes and server-side code.
 *
 * DO NOT USE IN BROWSER CODE
 */

import { InferenceService, StudioAnalysisService, InferenceConfig } from './ai';

// Singleton for server-wide AI services
let globalInferenceService: InferenceService | null = null;
let globalStudioAnalysisService: StudioAnalysisService | null = null;

/**
 * Get or create the global inference service singleton.
 */
export function getInferenceService(): InferenceService {
  if (!globalInferenceService) {
    const config: InferenceConfig = {
      google: {
        apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
        textModel: process.env.GEMINI_TEXT_MODEL,
        audioModel: process.env.GEMINI_AUDIO_MODEL,
      },
      acpCompute: {
        apiKey: process.env.ACP_COMPUTE_KEY || '',
        agentId: process.env.ACP_AGENT_ID,
        baseUrl: process.env.ACP_COMPUTE_URL,
        model: process.env.ACP_COMPUTE_MODEL,
      },
      venice: {
        apiKey: process.env.VENICE_API_KEY || '',
        baseUrl: process.env.VENICE_API_URL,
        model: process.env.VENICE_MODEL,
      },
      kilocode: {
        apiKey: process.env.KILOCODE_API_KEY || '',
        baseUrl: process.env.KILOCODE_API_URL,
        model: process.env.KILOCODE_MODEL,
      },
      routeway: {
        apiKey: process.env.ROUTEWAY_API_KEY || '',
        baseUrl: process.env.ROUTEWAY_API_URL,
        model: process.env.ROUTEWAY_MODEL,
      },
      fallbackOrder: ["acpCompute", "kilocode", "venice", "routeway", "google"],
    };
    globalInferenceService = new InferenceService(config);

    const active = [
      config.acpCompute?.apiKey ? "acpCompute" : null,
      config.kilocode?.apiKey ? "kilocode" : null,
      config.venice?.apiKey ? "venice" : null,
      config.routeway?.apiKey ? "routeway" : null,
      config.google?.apiKey ? "google" : null,
    ].filter(Boolean);
    console.log(`[InferenceService] Active providers: ${active.join(" → ") || "none"}`);
    console.log(`[InferenceService] Fallback order: ${config.fallbackOrder?.join(" → ")}`);
  }
  return globalInferenceService;
}

/**
 * Get or create the global studio analysis service singleton.
 */
export function getStudioAnalysisService(): StudioAnalysisService {
  if (!globalStudioAnalysisService) {
    globalStudioAnalysisService = new StudioAnalysisService(getInferenceService());
  }
  return globalStudioAnalysisService;
}

/**
 * Start the ACP listener as a long-running worker.
 *
 * Used by the Express backend (`services/voisss-backend`) via a tiny shim
 * that calls this function and registers signal handlers. Centralising the
 * startup logic here means there is exactly one place where the listener's
 * env vars are interpreted and the process is bound.
 */
export async function startAcpListenerWorker(): Promise<void> {
  throw new Error(
    'ACP autonomous job bidding is retired. VOISSS does not run unattended economic bidding workers in the focused license-evidence product.'
  );
}
