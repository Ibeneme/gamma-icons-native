import { angleToCoords, resolveGradient } from '../src/core';

describe('angleToCoords', () => {
  it.each([
    [0, 12, 24, 12, 0], [90, 0, 12, 24, 12], [180, 12, 0, 12, 24], [270, 24, 12, 0, 12], [135, 0, 0, 24, 24], [-90, 24, 12, 0, 12], [450, 0, 12, 24, 12],
  ])('%s degrees', (angle, x1, y1, x2, y2) => {
    expect(angleToCoords(angle)).toEqual({ x1, y1, x2, y2 });
  });

  it.each([undefined, NaN, Infinity, 'x' as unknown as number])('falls back to 135 for %s', (angle) => {
    expect(angleToCoords(angle)).toEqual(angleToCoords(135));
  });
});

describe('resolveGradient', () => {
  it('spaces stops evenly and ignores unusable colours', () => {
    expect(resolveGradient({ colors: ['a', '', 'b', null as unknown as string, 'c'] })?.stops.map((stop) => stop.offset)).toEqual([0, 0.5, 1]);
    expect(resolveGradient({ colors: ['a', 'b', 'c', 'd'] })?.stops.map((stop) => stop.offset)).toEqual([0, 0.333, 0.667, 1]);
  });

  it('has nothing to draw without colours', () => {
    expect(resolveGradient()).toBeUndefined();
    expect(resolveGradient({ colors: [] })).toBeUndefined();
    expect(resolveGradient({} as never)).toBeUndefined();
  });
});
