import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The live site sends this policy (Cloudflare reads public/_headers); `npm run dev` does not, so a
// policy that blocks the 3D board only shows up in production. Guard what 3D Chess needs.
const headers = readFileSync(fileURLToPath(new URL('../public/_headers', import.meta.url)), 'utf8');
const policy = /^\s+Content-Security-Policy:\s*(.+)$/m.exec(headers)![1];
const directive = (name: string) =>
  policy.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name)?.slice(1) ?? [];

describe('Content-Security-Policy for 3D Chess', () => {
  it('lets the meshopt model decoder compile its WebAssembly', () => {
    expect(directive('script-src')).toContain("'wasm-unsafe-eval'");
    expect(directive('script-src')).not.toContain("'unsafe-eval'");
  });
  it('lets three.js read embedded model textures through blob: URLs', () => {
    expect(directive('connect-src')).toContain('blob:');
    expect(directive('img-src')).toContain('blob:');
  });
});
