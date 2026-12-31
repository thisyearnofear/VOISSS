import { describe, expect, it } from 'vitest';
import { POST } from './route';

describe('POST /api/elevenlabs/import (retired)', () => {
  it('returns an explicit 410 migration response', async () => {
    const res = await POST();
    const json = await res.json();

    expect(res.status).toBe(410);
    expect(json.success).toBe(false);
    expect(json.error).toContain('retired');
    expect(json.successor).toBe('/sell');
  });
});
