import { describe, expect, it } from 'vitest';
import { logoOnApi } from './logo-on-api';

// User report 2026-12-12: the phone's hosted page (https) showed no
// organisation logo. Core names its logo with the host it calls itself, which
// in local testing is plain http on the Mac's address: an https page blocks it
// as mixed content. The logo is loaded from the API base the page already uses.

describe('the organisation logo is loaded from the API this SDK reaches', () => {
  it('moves an http logo on another host onto the https API base the phone uses', () => {
    expect(logoOnApi('http://172.20.10.3:3001/api/kyc/branding/logo/ast_123', 'https://172.20.10.3:3444/api/v1')).toBe(
      'https://172.20.10.3:3444/api/v1/branding/logo/ast_123',
    );
  });

  it('moves a localhost logo onto a relative (same-origin proxy) base', () => {
    expect(logoOnApi('http://localhost:3001/api/kyc/branding/logo/ast_123', '/api/v1')).toBe('/api/v1/branding/logo/ast_123');
  });

  it('takes the /api/v1 form and a relative path too', () => {
    expect(logoOnApi('https://api.example.test/api/v1/branding/logo/a-b_c', 'https://api.other.test/api/v1/')).toBe(
      'https://api.other.test/api/v1/branding/logo/a-b_c',
    );
    expect(logoOnApi('/api/kyc/branding/logo/ast_1', 'https://api.other.test/api/v1')).toBe(
      'https://api.other.test/api/v1/branding/logo/ast_1',
    );
  });

  it('leaves an integrator logo, a data URL and no logo alone', () => {
    expect(logoOnApi('https://cdn.example.test/logo.png', '/api/v1')).toBe('https://cdn.example.test/logo.png');
    expect(logoOnApi('data:image/png;base64,AAAA', '/api/v1')).toBe('data:image/png;base64,AAAA');
    expect(logoOnApi('https://cdn.example.test/api/kyc/branding/logo/x/extra.png', '/api/v1')).toBe(
      'https://cdn.example.test/api/kyc/branding/logo/x/extra.png',
    );
    expect(logoOnApi(undefined, '/api/v1')).toBeUndefined();
    expect(logoOnApi('', '/api/v1')).toBe('');
  });

  it('leaves the logo as served when the API base is unknown', () => {
    const logo = 'http://localhost:3001/api/kyc/branding/logo/ast_1';
    expect(logoOnApi(logo, undefined)).toBe(logo);
  });
});
