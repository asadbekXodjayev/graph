import { describe, it, expect } from 'vitest';
import { hitTestScene } from '../hit-test';
import type { Scene } from '@graphforge/core';

const scene: Scene = {
  primitives: [
    {
      kind: 'group',
      owner: { kind: 'node', id: 'n1' },
      children: [{ kind: 'rect', x: 0, y: 0, width: 100, height: 50 }],
    },
    {
      kind: 'group',
      owner: { kind: 'node', id: 'n2' },
      transform: { x: 60, y: 20 },
      children: [{ kind: 'rect', x: 0, y: 0, width: 100, height: 50 }],
    },
    {
      kind: 'path',
      owner: { kind: 'edge', id: 'e1' },
      d: 'M 300 300 L 400 300',
      strokeWidth: 2,
    },
  ],
};

describe('hitTestScene', () => {
  it('hits a node by its owner group', () => {
    expect(hitTestScene(scene, { x: 10, y: 10 })).toEqual({ kind: 'node', id: 'n1' });
  });

  it('returns the topmost owner on overlap', () => {
    // point (70,30) is inside both n1 and the later-painted n2 -> n2 wins
    expect(hitTestScene(scene, { x: 70, y: 30 })).toEqual({ kind: 'node', id: 'n2' });
  });

  it('hits an edge path (approximate bbox)', () => {
    expect(hitTestScene(scene, { x: 350, y: 300 })).toEqual({ kind: 'edge', id: 'e1' });
  });

  it('misses empty space', () => {
    expect(hitTestScene(scene, { x: 1000, y: 1000 })).toEqual({ kind: 'none' });
  });
});
