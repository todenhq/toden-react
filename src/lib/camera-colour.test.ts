import { describe, expect, it } from 'vitest';
import vectors from './camera-colour.vectors.json';
import {
  CAMERA_COLOUR,
  INITIAL_COLOUR_STATE,
  colourHoldsStart,
  colourTripped,
  enoughLit,
  measureRgba,
  nextColourState,
  readColour,
  readColourOfRgb,
  type ColourReading,
} from './camera-colour';

const W = 96;
const H = 72;

/** A synthetic RGBA frame: each pixel from `paint`, with a small seeded jitter like sensor noise. */
function frame(paint: (x: number, y: number) => [number, number, number], jitter = 0): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.round(((seed / 2147483648) * 2 - 1) * jitter);
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b] = paint(x, y);
      const i = (y * W + x) * 4;
      // The same noise on all three channels is brightness noise, as an
      // infrared sensor gives; a second, smaller draw per channel is the
      // trace of colour a codec leaves.
      const n = noise();
      data[i] = r + n + Math.round(noise() / 4);
      data[i + 1] = g + n + Math.round(noise() / 4);
      data[i + 2] = b + n + Math.round(noise() / 4);
      data[i + 3] = 255;
    }
  }
  return data;
}

/** An infrared-like picture: a bright even face on a darker room, all grey. */
const infrared = frame((x, y) => {
  const inFace = x > 30 && x < 66 && y > 12 && y < 60;
  const v = inFace ? 150 : 70 + Math.round((y / H) * 30);
  return [v, v, v];
}, 6);

/** A colour camera in a dim room under a warm, weak bulb: low saturation, low light. */
const dimWarm = frame((x, y) => {
  const inFace = x > 30 && x < 66 && y > 12 && y < 60;
  return inFace ? [66, 54, 46] : [50, 46, 42];
}, 4);

describe('camera colour rules', () => {
  it('are the shared vectors', () => {
    expect(CAMERA_COLOUR).toEqual(vectors.rules);
  });

  it.each(vectors.readings)('reads $name as $expect', ({ luma, chroma, expect: want }) => {
    expect(readColour(luma, chroma)).toBe(want);
  });

  it.each(vectors.rgb)('reads the mean colour $name as $expect', ({ rgb, expect: want }) => {
    expect(readColourOfRgb(rgb as [number, number, number])).toBe(want);
  });

  it.each(vectors.lit)('counts $name as enough: $expect', ({ lit, total, expect: want }) => {
    expect(enoughLit(lit, total)).toBe(want);
  });

  it('does not judge a missing mean colour', () => {
    expect(readColourOfRgb(null)).toBe('unjudged');
    expect(readColourOfRgb([Number.NaN, 1, 1])).toBe('unjudged');
  });
});

describe('measureRgba', () => {
  it('catches an infrared-like grey picture with margin', () => {
    const m = measureRgba(infrared, W, H);
    expect(m.chroma).toBeLessThan(CAMERA_COLOUR.chromaFloor / 2);
    expect(readColour(m.luma, m.chroma)).toBe('colourless');
  });

  it('never catches a colour camera in dim warm light', () => {
    const m = measureRgba(dimWarm, W, H);
    expect(m.luma).toBeGreaterThanOrEqual(CAMERA_COLOUR.lumaMin);
    expect(m.chroma).toBeGreaterThan(CAMERA_COLOUR.chromaFloor);
    expect(readColour(m.luma, m.chroma)).toBe('colour');
  });

  it('judges only the rectangle it is given', () => {
    const rect = { x0: 31, y0: 13, x1: 66, y1: 60 };
    expect(readColour(...Object.values(measureRgba(dimWarm, W, H, rect)) as [number, number])).toBe('colour');
    expect(measureRgba(infrared, W, H, rect).luma).toBeGreaterThan(140);
  });

  it('skips a frame too dark to judge', () => {
    const dark = frame(() => [18, 16, 15], 2);
    const m = measureRgba(dark, W, H);
    expect(readColour(m.luma, m.chroma)).toBe('unjudged');
  });

  it('counts only the lit pixels, so a dark room around a grey face is still caught', () => {
    const greyFaceDarkRoom = frame((x, y) => {
      const inFace = x > 30 && x < 66 && y > 12 && y < 60;
      return inFace ? [150, 150, 150] : [12, 30, 8];
    }, 2);
    const m = measureRgba(greyFaceDarkRoom, W, H);
    expect(m.luma).toBeGreaterThan(140);
    expect(readColour(m.luma, m.chroma)).toBe('colourless');
  });

  it('says nothing for an empty rectangle', () => {
    expect(readColour(...Object.values(measureRgba(infrared, W, H, { x0: 5, y0: 5, x1: 5, y1: 9 })) as [number, number])).toBe(
      'unjudged',
    );
  });
});

describe('the decision', () => {
  it.each(vectors.sequences)('$name', ({ readings, verdicts, holds, tripped }) => {
    let state = INITIAL_COLOUR_STATE;
    readings.forEach((reading, i) => {
      const next = nextColourState(state, reading as ColourReading);
      expect(next.verdict, `reading ${i}`).toBe(verdicts[i]);
      expect(colourHoldsStart(next), `holds after reading ${i}`).toBe(holds[i]);
      expect(colourTripped(state, next), `tripped at reading ${i}`).toBe(tripped[i]);
      state = next;
    });
  });

  it('needs several readings, so one frame never refuses the feed', () => {
    const once = nextColourState(INITIAL_COLOUR_STATE, 'colourless');
    expect(once.verdict).not.toBe('no_colour');
    expect(CAMERA_COLOUR.confirmReadings * CAMERA_COLOUR.sampleIntervalMs).toBeGreaterThanOrEqual(1000);
  });
});
