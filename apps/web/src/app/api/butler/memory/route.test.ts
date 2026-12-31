import { describe, it, expect } from 'vitest';

const { GET, POST } = await import('@/app/api/butler/memory/route');

describe('/api/butler/memory (retired)', () => {
  it('GET returns 410 with a retirement code', async () => {
    const res = await GET();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe('BUTLER_MEMORY_RETIRED');
  });

  it('POST returns 410 with a retirement code', async () => {
    const res = await POST();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.code).toBe('BUTLER_MEMORY_RETIRED');
  });
});
