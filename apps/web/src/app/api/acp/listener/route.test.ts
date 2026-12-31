import { describe, it, expect } from 'vitest';

const { GET, POST } = await import('@/app/api/acp/listener/route');

describe('/api/acp/listener (retired)', () => {
  it('GET returns 410 with a retirement code', async () => {
    const res = await GET();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe('ACP_LISTENER_RETIRED');
  });

  it('POST returns 410 with a retirement code', async () => {
    const res = await POST();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe('ACP_LISTENER_RETIRED');
  });
});
