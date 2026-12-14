/**
 * The organisation's logo, served by the API itself
 * (`/api/kyc/branding/logo/<id>`, or its `/api/v1` form), is addressed with
 * whatever host the server calls itself. That host can be one this page
 * cannot load: plain http on an https page (the browser blocks it as mixed
 * content), or a network address a phone cannot reach. The logo is then
 * missing from the header (user, 2026-12-12, the phone's hosted page). So
 * only its path is kept and the SDK's own API base goes in front, as the
 * Sandbox sample images already are (lib/sample-documents.ts). Any other URL
 * (an integrator's own logo, a data URL) is left as it is.
 */
export function logoOnApi(logo: string | undefined, apiBase: string | undefined): string | undefined {
  if (!logo || apiBase === undefined) return logo;
  const path = logo.match(/^(?:https?:\/\/[^/]+)?\/api\/(?:kyc|v1)(\/branding\/logo\/[A-Za-z0-9_-]+)(?:[?#].*)?$/)?.[1];
  return path ? `${apiBase.replace(/\/+$/, '')}${path}` : logo;
}
