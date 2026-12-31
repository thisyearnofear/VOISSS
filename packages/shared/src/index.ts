// Core types. Retired mission/socialfi expansion types, engagement, market-intelligence,
// Butler-memory, and Firecrawl services are intentionally not exported here;
// use focused license/audio/payment types for new product work.
export * from './types/audio';
export * from './types/audio-version';
export * from './types/api.types';
export * from './types/license';

// API route registry (single source of truth for HTTP endpoints)
export * from './api/routes';

// Re-export from ./types excluding ApiResponse/ApiResponseSchema (conflicts with api.types)
export {
  MissionContextSchema, type MissionContext,
  VoiceRecordingSchema, type VoiceRecording,
  type MissionRecording,
  UserSchema, type User,
  RecordingMetadataSchema, type RecordingMetadata,
  TagSchema, type Tag,
  RecordingFilterSchema, type RecordingFilter,
  CommunitySchema, type Community,
  RecordingSchema, type Recording,
  AgentCategorySchema, type AgentCategory,
  ServiceTierSchema, type ServiceTier,
  AgentProfileSchema, type AgentProfile,
  AgentMetadataSchema, type AgentMetadata,
  FeedbackSchema, type Feedback,
  AgentReputationSchema, type AgentReputation,
  VoiceGenerationRequestSchema, type VoiceGenerationRequest,
  VoiceGenerationResultSchema, type VoiceGenerationResult,
  type USDCAmount, type TokenAmount,
} from './types';

// Services
export * from './services/database-service';
export * from './services/memory-database';
export * from './services/cross-platform-storage';
export * from './services/ipfs-service';
export * from './services/payment/types';
export * from './services/payment/x402Client';
export * from './services/payment/PaymentRouter';
export * from './services/audio/ai/elevenlabs-service';
// Hooks - use deep imports to avoid pulling React into server bundles.
// Retired engagement/token-gating hooks are intentionally not documented here.

// Utils
export * from './utils/formatters';

// Config. Legacy platform reward and token-access configuration stays deep-import-only
// for disabled compatibility internals; it is not part of the focused public surface.
export { PLATFORM_FEATURES } from './config/features';
export type { FeatureFlags } from './config/features';
export * from './config/copy';

// Constants
export * from './constants';
export * from './constants/languages';
