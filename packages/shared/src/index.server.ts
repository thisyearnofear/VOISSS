/**
 * Server-only exports for VOISSS shared package
 * 
 * This entry point should ONLY be imported in:
 * - Server-side API routes
 * - Next.js server actions
 * - Node.js backend services
 * 
 * Do NOT import in browser/client components
 */

// Re-export everything from main index (for type safety and configs)
export * from './index';

// Server-only database adapters
export { PostgresDatabase, createPostgresDatabase } from './services/postgres-database';

// Retired mission services are intentionally not exported from the focused server surface.

// Server-only AI services
export * from './services/ai';

// Server initialization helpers (recommended for API routes)
export {
  getInferenceService,
  getStudioAnalysisService
} from './services/server-initialization';
