import { VerificationApiError } from '../services/api';
import type { TextFn } from '../i18n/types';

/**
 * The upload refusal for a PDF that needs a password to open. The server
 * answers 400 with this `code` beside its English sentence; the SDK shows its
 * own, translated, wording instead.
 */
export const PDF_PASSWORD_PROTECTED = 'pdf_password_protected';

/** Whether an upload was refused because the PDF is locked with a password. */
export function isPdfPasswordProtected(err: unknown): boolean {
  return err instanceof VerificationApiError && err.body?.code === PDF_PASSWORD_PROTECTED;
}

/**
 * What a failed document upload says where the file was picked: the locked-PDF
 * sentence when that was the refusal, else the step's own [fallbackKey].
 */
export function uploadRefusalText(err: unknown, fallbackKey: string, t: TextFn): string {
  return t(isPdfPasswordProtected(err) ? 'general.error.pdfPasswordProtected' : fallbackKey);
}
