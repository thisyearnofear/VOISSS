import { describe, it, expect } from 'vitest';
import { GET, POST } from '@/app/api/agents/voice-clone/route';

describe('/api/agents/voice-clone retirement', () => {
  it('GET returns 410 because voice cloning is not an agent API capability', async () => {
    const res = await GET();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe('AGENT_VOICE_CLONE_RETIRED');
  });

  it('POST returns 410 because voice cloning is not an agent API capability', async () => {
    const res = await POST();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.code).toBe('AGENT_VOICE_CLONE_RETIRED');
  });
});
