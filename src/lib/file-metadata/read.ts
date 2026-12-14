// Reading a picked file's own details before the SDK compresses it: its type,
// size, extension and last-modified time, and for an image the EXIF and XMP
// it carries (camera, settings, dates, the GPS position). Never its name.
// Best effort and bounded: a file that cannot be read gives what could be.
// A PDF is not read here: it is sent as it is, and the server reads it.
import { readExif } from './exif';
import { findExifBlock, findXmp, xmpFlags } from './exif-scan';
import { compactFileMetadata, localIsoWithOffset, type FileMetadataValues } from './types';

/** How far into an image the EXIF block is looked for (an HEIC can hold it late). */
const EXIF_SCAN_BYTES = 8 * 1024 * 1024;
/** How far the XMP packet is looked for: a JPEG writes it near the start. */
const XMP_SCAN_BYTES = 256 * 1024;

/** PURE. The file's extension, lower case, from its name; the name itself is never kept. */
export function extensionOf(name: string | undefined): string | undefined {
  const match = name ? /\.([a-z0-9]{1,10})$/i.exec(name) : null;
  return match ? match[1]!.toLowerCase() : undefined;
}

/** PURE. The details of an image's bytes: EXIF and XMP (raw; the server cleans them). */
export function imageMetadataOf(bytes: Uint8Array): FileMetadataValues {
  const block = findExifBlock(bytes, EXIF_SCAN_BYTES);
  const exif = block ? readExif(block) : null;
  const xmp = findXmp(bytes, XMP_SCAN_BYTES);
  return {
    capture: { ...exif?.capture, ...(xmp ? xmpFlags(xmp) : {}) },
    file: exif?.file,
    software: exif?.software,
    location: exif?.location,
    ...(exif ? { hadLocation: exif.hadLocation } : {}),
  };
}

/** The original file's details, or null when nothing could be read. Never throws. */
export async function readFileMetadata(file: Blob): Promise<FileMetadataValues | null> {
  try {
    const named = file as Blob & { name?: string; lastModified?: number };
    const facts: FileMetadataValues = {
      file: {
        mimeType: file.type.split(';')[0] || undefined,
        sizeBytes: file.size,
        extension: extensionOf(named.name),
        lastModified: named.lastModified ? localIsoWithOffset(new Date(named.lastModified)) : undefined,
      },
    };
    if (!file.type.startsWith('image/')) return compactFileMetadata(facts);
    const bytes = new Uint8Array(await file.slice(0, EXIF_SCAN_BYTES).arrayBuffer());
    const image = imageMetadataOf(bytes);
    return compactFileMetadata({ ...image, file: { ...image.file, ...facts.file } });
  } catch {
    return null;
  }
}
