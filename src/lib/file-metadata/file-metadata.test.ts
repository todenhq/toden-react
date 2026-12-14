import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi } from '../../services/api';
import { captureUploadOptions, rememberCaptureSource, resetCaptureSources } from '../document-capture-source';
import { readExif } from './exif';
import { liveCaptureMetadata, noteCameraSettings, resetCameraSettings } from './live';
import { extensionOf, readFileMetadata } from './read';
import { compactFileMetadata, localIsoWithOffset } from './types';

// A file's own details, read before compression and sent as `fileMetadata`.
// Synthetic EXIF only: a big-endian TIFF block with a camera, a date and a
// GPS position (0.5 N, 0.25 W), built here.

type Entry = { tag: number; ascii?: string; short?: number; long?: number; rational?: Array<[number, number]> };

function directory(entries: Entry[], start: number): number[] {
  const sorted = [...entries].sort((a, b) => a.tag - b.tag);
  const size = 2 + sorted.length * 12 + 4;
  const table: number[] = [0, sorted.length];
  const extra: number[] = [];
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  for (const e of sorted) {
    let type = 3;
    let count = 1;
    let data: number[] = [];
    if (e.ascii !== undefined) { type = 2; data = [...e.ascii].map((c) => c.charCodeAt(0)).concat(0); count = data.length; }
    else if (e.short !== undefined) { data = [e.short >> 8, e.short & 255]; }
    else if (e.rational) { type = 5; count = e.rational.length; data = e.rational.flatMap(([a, b]) => [...u32(a), ...u32(b)]); }
    table.push(e.tag >> 8, e.tag & 255, 0, type, ...u32(count));
    if (data.length <= 4) table.push(...data, ...new Array(4 - data.length).fill(0));
    else { table.push(...u32(start + size + extra.length)); extra.push(...data); }
  }
  return [...table, 0, 0, 0, 0, ...extra];
}

function syntheticExif(): Uint8Array {
  const ifd0 = (exifAt: number, gpsAt: number): Entry[] => [
    { tag: 0x010f, ascii: 'Synthetic' }, { tag: 0x0110, ascii: 'Test Phone 1' },
    { tag: 0x8769, long: exifAt },
    { tag: 0x8825, long: gpsAt },
  ];
  // The two directory pointers are LONGs, patched into their entries after the table is laid out.
  const exif: Entry[] = [{ tag: 0x9003, ascii: '2024:09:01 10:22:33' }, { tag: 0x9011, ascii: '+01:00' }, { tag: 0x8827, short: 64 }];
  const gps: Entry[] = [
    { tag: 1, ascii: 'N' }, { tag: 2, rational: [[0, 1], [30, 1], [0, 1]] },
    { tag: 3, ascii: 'W' }, { tag: 4, rational: [[0, 1], [15, 1], [0, 1]] }, { tag: 0x1f, rational: [[8, 1]] },
  ];
  const withLongs = (entries: Entry[], start: number) => {
    const bytes = directory(entries.map((e) => (e.long !== undefined ? { tag: e.tag, short: 0 } : e)), start);
    entries.filter((e) => e.long !== undefined).forEach((e) => {
      const index = [...entries].sort((a, b) => a.tag - b.tag).indexOf(e);
      const at = 2 + index * 12;
      const value = e.long!;
      bytes.splice(at + 2, 2, 0, 4);
      bytes.splice(at + 8, 4, (value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);
    });
    return bytes;
  };
  const firstSize = withLongs(ifd0(0, 0), 8).length;
  const exifBytes = directory(exif, 8 + firstSize);
  const gpsAt = 8 + firstSize + exifBytes.length;
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, ...withLongs(ifd0(8 + firstSize, gpsAt), 8), ...exifBytes, ...directory(gps, gpsAt)];
  return new Uint8Array([...'Exif\0\0'].map((c) => c.charCodeAt(0)).concat(tiff));
}

/** A tiny JPEG-shaped file with the block as its APP1 segment. */
function syntheticJpeg(name = 'IMG_0001.JPG'): File {
  const block = syntheticExif();
  const length = block.length + 2;
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 255, ...block, 0xff, 0xd9]);
  return new File([bytes], name, { type: 'image/jpeg', lastModified: Date.UTC(2024, 8, 1, 9, 30) });
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetCameraSettings();
  resetCaptureSources();
});

describe('the EXIF reader', () => {
  it('reads the camera, the date with its offset and the GPS position', () => {
    const facts = readExif(syntheticExif());
    expect(facts?.capture).toMatchObject({ make: 'Synthetic', model: 'Test Phone 1', takenAt: '2024:09:01 10:22:33+01:00', iso: 64 });
    expect(facts?.location).toEqual({ latitude: 0.5, longitude: -0.25, accuracy: 8 });
    expect(facts?.hadLocation).toBe(true);
  });
});

describe('readFileMetadata', () => {
  it('reads a picked image before compression: its EXIF, type, size and extension, never its name', async () => {
    const file = syntheticJpeg('Jane Doe passport.JPG');
    const values = await readFileMetadata(file);
    expect(values?.capture).toMatchObject({ make: 'Synthetic', takenAt: '2024:09:01 10:22:33+01:00' });
    expect(values?.file).toMatchObject({ mimeType: 'image/jpeg', sizeBytes: file.size, extension: 'jpg' });
    expect(values?.file?.lastModified).toMatch(/^2024-09-01T\d{2}:30:00[+-]\d{2}:\d{2}$/);
    expect(values?.location).toEqual({ latitude: 0.5, longitude: -0.25, accuracy: 8 });
    expect(JSON.stringify(values)).not.toContain('Jane');
  });

  it('reads only the file facts of a PDF, and survives bytes it cannot read', async () => {
    const pdf = new File(['%PDF-1.7 synthetic'], 'statement.pdf', { type: 'application/pdf' });
    expect(await readFileMetadata(pdf)).toMatchObject({ file: { mimeType: 'application/pdf', extension: 'pdf' } });
    const junk = new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' });
    expect(await readFileMetadata(junk)).toMatchObject({ file: { mimeType: 'image/png', sizeBytes: 3 } });
  });

  it('keeps only an extension', () => {
    expect(extensionOf('a.b.HEIC')).toBe('heic');
    expect(extensionOf('noextension')).toBeUndefined();
  });
});

describe('live captures', () => {
  it('say the camera track\'s resolution and frame rate and the moment of capture', () => {
    noteCameraSettings('document', { getSettings: () => ({ width: 1920, height: 1080, frameRate: 30 }) } as unknown as MediaStreamTrack);
    const at = new Date(2026, 11, 13, 10, 0, 0);
    expect(liveCaptureMetadata('document', at)).toEqual({ capture: { frameWidth: 1920, frameHeight: 1080, frameRate: 30, takenAt: localIsoWithOffset(at) } });
    expect(liveCaptureMetadata('face', at)).toEqual({ capture: { takenAt: localIsoWithOffset(at) } });
  });

  it('writes the local time with its offset', () => {
    expect(localIsoWithOffset(new Date(2026, 0, 2, 3, 4, 5))).toMatch(/^2026-01-02T03:04:05[+-]\d{2}:\d{2}$/);
    expect(compactFileMetadata({ capture: {}, file: { sizeBytes: undefined } })).toBeNull();
  });
});

describe('the upload', () => {
  async function sentForm(run: (api: ReturnType<typeof createVerificationApi>) => Promise<unknown>): Promise<FormData> {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ mediaId: 'media_1' }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await run(createVerificationApi('https://core.example.test', 'pk_test_example'));
    return (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as FormData;
  }

  it('sends a picked file\'s details as fileMetadata', async () => {
    const form = await sentForm((api) => api.upload(syntheticJpeg(), 'proof_of_address', { capture: 'upload' }));
    const sent = JSON.parse(String(form.get('fileMetadata')));
    expect(sent.capture.make).toBe('Synthetic');
    expect(sent.location).toEqual({ latitude: 0.5, longitude: -0.25, accuracy: 8 });
  });

  it('sends the details kept with an ID photo from its original, and none for a sample', async () => {
    rememberCaptureSource('data:image/jpeg;base64,AAAA', 'upload', { capture: { make: 'Synthetic' } });
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    const form = await sentForm((api) => api.upload(blob, 'document_front', captureUploadOptions('data:image/jpeg;base64,AAAA')));
    expect(JSON.parse(String(form.get('fileMetadata')))).toEqual({ capture: { make: 'Synthetic' } });
    rememberCaptureSource('data:image/jpeg;base64,BBBB', 'upload');
    const none = await sentForm((api) => api.upload(blob, 'document_front', captureUploadOptions('data:image/jpeg;base64,BBBB')));
    expect(none.has('fileMetadata')).toBe(false);
  });

  it('sends a live capture\'s camera details', async () => {
    noteCameraSettings('face', { getSettings: () => ({ width: 1280, height: 720, frameRate: 30 }) } as unknown as MediaStreamTrack);
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    const form = await sentForm((api) => api.upload(blob, 'selfie'));
    expect(JSON.parse(String(form.get('fileMetadata'))).capture).toMatchObject({ frameWidth: 1280, frameHeight: 720, frameRate: 30 });
  });
});
