import { describe, expect, it } from 'vitest';
import { resolveQuality } from '../src/board3d/quality';

const phone = { cores: 8, coarsePointer: true, screenWidth: 400 };
const laptop = { cores: 8, coarsePointer: false, screenWidth: 1440 };
const oldPc = { cores: 4, coarsePointer: false, screenWidth: 1440 };

describe('3D quality', () => {
  it('picks Low on phones and machines with 4 cores or fewer', () => {
    expect(resolveQuality('auto', phone).level).toBe('low');
    expect(resolveQuality('auto', oldPc).level).toBe('low');
  });

  it('picks High on bigger machines', () => {
    expect(resolveQuality('auto', laptop)).toEqual({ level: 'high', shadows: true, dpr: 2 });
  });

  it('turns shadows off and caps the pixel ratio at 1.5 on Low', () => {
    expect(resolveQuality('auto', phone)).toEqual({ level: 'low', shadows: false, dpr: 1.5 });
  });

  it('obeys a setting chosen by hand', () => {
    expect(resolveQuality('high', phone).level).toBe('high');
    expect(resolveQuality('low', laptop).level).toBe('low');
  });
});
