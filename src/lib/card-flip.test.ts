import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  CARD_FLIP_EASE,
  CARD_FLIP_FADE_MS,
  CARD_FLIP_MS,
  SIDE_FLIP_MS,
  CARD_FLIP_PERSPECTIVE,
  FLICK_DISTANCE,
  cardSideStyle,
  faceAngle,
  faceStyle,
  faceTakesPart,
  flickSide,
  flickWay,
  restingCardAngle,
  tabTurnWay,
} from './card-flip';

// Turning a document over (user, 2026-12-09): the review's card and the viewer
// turn as the capture guide's sample card turns when it asks for the back.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe('the turn', () => {
  it('is the capture guide’s length, curve and depth', () => {
    expect(CARD_FLIP_MS).toBe(800);
    // Switching sides answers a tap: faster than the guide's teaching turn.
    expect(SIDE_FLIP_MS).toBe(450);
    expect(SIDE_FLIP_MS).toBeLessThan(CARD_FLIP_MS);
    expect(CARD_FLIP_EASE).toBe('cubic-bezier(0.65, 0, 0.35, 1)');
    expect(CARD_FLIP_PERSPECTIVE).toBe(900);
  });

  it('is the one the capture guide itself plays', () => {
    for (const rel of ['components/viewfinder/DocumentGhost.tsx', 'components/viewfinder/TurnOverPrompt.tsx']) {
      const file = read(rel);
      expect({ rel, uses: file.includes('transition: `transform ${CARD_FLIP_MS}ms ${CARD_FLIP_EASE}`') }).toEqual({ rel, uses: true });
      expect({ rel, depth: file.includes('perspective: `${CARD_FLIP_PERSPECTIVE}px`') }).toEqual({ rel, depth: true });
    }
  });
});

describe('faceAngle', () => {
  it('holds the side shown towards the person', () => {
    expect(faceAngle(0, 0)).toBe(0);
    expect(faceAngle(1, 1)).toBe(0);
  });

  it('turns the front away one way going to the back, and brings it round the other way coming back', () => {
    // Front shown: the back waits at -180. Back shown: the front has turned to 180.
    expect(faceAngle(1, 0)).toBe(-180);
    expect(faceAngle(0, 1)).toBe(180);
  });
});

describe('faceTakesPart', () => {
  it('moves only the face leaving and the face arriving', () => {
    expect(faceTakesPart(0, 2, 0)).toBe(true);
    expect(faceTakesPart(2, 2, 0)).toBe(true);
    expect(faceTakesPart(1, 2, 0)).toBe(false);
  });
});

describe('faceStyle', () => {
  it('turns with the back of each face hidden, so the faces change over at a quarter turn', () => {
    expect(faceStyle(0, 1, 0, false)).toEqual({
      transform: 'rotateY(180deg)',
      backfaceVisibility: 'hidden',
      WebkitBackfaceVisibility: 'hidden',
      transition: 'transform 450ms cubic-bezier(0.65, 0, 0.35, 1)',
    });
  });

  it('jumps a face out of the turn unseen, so it never sweeps through view', () => {
    expect(faceStyle(1, 2, 0, false)).toMatchObject({ visibility: 'hidden', transition: 'none' });
  });

  it('cross-fades under reduced motion, with no movement', () => {
    expect(faceStyle(1, 1, 0, true)).toEqual({ opacity: 1, transition: `opacity ${CARD_FLIP_FADE_MS}ms ease` });
    expect(faceStyle(0, 1, 0, true)).toEqual({ opacity: 0, transition: `opacity ${CARD_FLIP_FADE_MS}ms ease` });
  });
});

describe('the review’s card', () => {
  it('rests with the side shown towards the person, the other half a turn on', () => {
    expect(restingCardAngle(0)).toBe(0);
    expect(restingCardAngle(1)).toBe(180);
    expect(cardSideStyle(0, 0, 0, false).transform).toBe('rotateY(0deg)');
    expect(cardSideStyle(1, 0, 0, false).transform).toBe('rotateY(180deg)');
  });

  it('turns by a tab the capture guide’s way going to the back, the other way coming back', () => {
    expect(tabTurnWay(0, 1)).toBe(1);
    expect(tabTurnWay(1, 0)).toBe(-1);
  });

  it('turns either way from either side without a face jumping round', () => {
    // Front to back by a flick to the left: the right edge comes over to the left.
    const angle = 0 + -1 * 180;
    expect(cardSideStyle(0, angle, 1, false).transform).toBe('rotateY(-180deg)');
    expect(cardSideStyle(1, angle, 1, false).transform).toBe('rotateY(0deg)');
    expect(cardSideStyle(1, angle, 1, false).transition).toBe('transform 450ms cubic-bezier(0.65, 0, 0.35, 1)');
  });

  it('cross-fades under reduced motion', () => {
    expect(cardSideStyle(1, 180, 1, true)).toEqual({ opacity: 1, transition: `opacity ${CARD_FLIP_FADE_MS}ms ease` });
    expect(cardSideStyle(0, 180, 1, true).opacity).toBe(0);
  });
});

describe('flickWay', () => {
  it('reads a long sideways drag at any speed, the way the finger went', () => {
    expect(flickWay(-FLICK_DISTANCE, 0, 2000)).toBe(-1);
    expect(flickWay(FLICK_DISTANCE, 10, 2000)).toBe(1);
  });

  it('reads a short quick flick', () => {
    expect(flickWay(-30, 0, 60)).toBe(-1);
  });

  it('ignores a tap, a slow short drag and a scroll', () => {
    expect(flickWay(5, 0, 50)).toBeNull();
    expect(flickWay(30, 0, 400)).toBeNull();
    expect(flickWay(60, 80, 100)).toBeNull();
  });
});

describe('flickSide', () => {
  it('shows the back towards the start of the line and the front towards the end, as pages turn', () => {
    expect(flickSide(-1)).toBe(1);
    expect(flickSide(1)).toBe(0);
  });

  it('mirrors right to left', () => {
    expect(flickSide(1, true)).toBe(1);
    expect(flickSide(-1, true)).toBe(0);
  });
});
