import type { CornersProblem, DocumentQuad, PixelRect, VisibleRegion } from '../lib/document-corners';
import type { FaceReading } from '../lib/face-in-document';

export interface CardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UseDocumentDetectionOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled?: boolean;
  /**
   * Keep finding and judging the card, but take no photo yet (the side's
   * recording is still too short to be checked). The photo is taken on the
   * first steady frame after the hold ends.
   */
  holdCapture?: boolean;
  /** The part of the frame the preview shows (object-cover hides the rest). */
  getVisibleRegion?: (frame: { width: number; height: number }) => VisibleRegion;
  /** The latest face reading while the camera faces the person (hooks/useFaceWatch.ts). */
  faceRef?: React.RefObject<FaceReading | null>;
  /**
   * True while a long document is framed upright (lib/document-turn.ts): the
   * search looks for the turned shape, and the photo is turned back to
   * landscape before it is handed over.
   */
  uprightDocument?: boolean;
  /**
   * The document's own width over height, landscape (lib/document-guide.ts):
   * the search grows a rectangle that stopped at a printed line (a barcode
   * band) to the card's outer edge.
   */
  documentAspect?: number;
}

export interface UseDocumentDetectionReturn {
  isCardDetected: boolean;
  isStable: boolean;
  /** When the card went still (performance.now), or null: the photo follows STABILITY_DURATION_MS later. */
  steadySince: number | null;
  /** The detected document's bounding box, in video pixels. */
  cardBounds: CardBounds | null;
  /** The video frame the bounds are measured in. */
  frameSize: { width: number; height: number } | null;
  /** Why no photo may be taken right now, or null when one may. */
  cornerProblem: CornersProblem | null;
  /** False when the detector cannot run here (see DETECTOR_START_TIMEOUT_MS). */
  detectorAvailable: boolean;
  capturedImage: string | null;
  /** The region of the frame the auto-capture kept, in video pixels. */
  captureBounds: PixelRect | null;
  /** The corners from the latest frame that passed the gate, else null. */
  getPassingQuad: () => DocumentQuad | null;
  reset: () => void;
}
