import { describe, it, expect } from 'vitest';
import { PLATFORM_FEATURES } from './features';

describe('Platform feature flags', () => {
  it('gamification is disabled by default', () => {
    expect(PLATFORM_FEATURES.gamification).toBe(false);
  });

  it('missions are disabled by default', () => {
    expect(PLATFORM_FEATURES.missions).toBe(false);
  });

  it('referrals are disabled by default', () => {
    expect(PLATFORM_FEATURES.referrals).toBe(false);
  });

  it('butler is disabled by default', () => {
    expect(PLATFORM_FEATURES.butler).toBe(false);
  });

  it('studio insights are enabled by default', () => {
    expect(PLATFORM_FEATURES.insights).toBe(true);
  });

  it('social sharing is disabled by default', () => {
    expect(PLATFORM_FEATURES.socialSharing).toBe(false);
  });

  it('newsletter capture is enabled by default', () => {
    expect(PLATFORM_FEATURES.newsletter).toBe(true);
  });

  it('elevenlabs import is disabled by default', () => {
    expect(PLATFORM_FEATURES.elevenlabsImport).toBe(false);
  });
});
