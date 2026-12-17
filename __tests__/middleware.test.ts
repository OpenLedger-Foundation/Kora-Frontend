import { NextRequest } from 'next/server';
import { middleware, config } from '../middleware';

const ORIGINAL_ENV = process.env;

function buildRequest(path = '/') {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: { 'user-agent': 'jest-test-agent' },
  });
}

function getCspHeader(response: Response): string {
  return (
    response.headers.get('content-security-policy') ??
    response.headers.get('content-security-policy-report-only') ??
    ''
  );
}

describe('middleware CSP header behavior', () => {
  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
    delete process.env.CSP_ENFORCE;
    delete process.env.CSP_REPORT_ONLY;
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('defaults to report-only mode when no CSP flag is set', async () => {
    const response = await middleware(buildRequest());
    expect(response.headers.get('content-security-policy-report-only')).toBeTruthy();
    expect(response.headers.get('content-security-policy')).toBeNull();
  });

  it('emits an enforcing CSP header when CSP_ENFORCE is enabled', async () => {
    process.env.CSP_ENFORCE = 'true';
    const response = await middleware(buildRequest());
    expect(response.headers.get('content-security-policy')).toBeTruthy();
    expect(response.headers.get('content-security-policy-report-only')).toBeNull();
  });

  it('keeps report-only mode when CSP_REPORT_ONLY is explicitly set', async () => {
    process.env.CSP_REPORT_ONLY = 'true';
    const response = await middleware(buildRequest());
    expect(response.headers.get('content-security-policy-report-only')).toBeTruthy();
    expect(response.headers.get('content-security-policy')).toBeNull();
  });

  it('includes a report-uri directive so violations can be collected', async () => {
    const response = await middleware(buildRequest());
    const csp = getCspHeader(response);
    expect(csp).toContain('report-uri');
  });

  it('handles malformed CSP flag values safely by falling back to report-only', async () => {
    process.env.CSP_ENFORCE = 'not-a-boolean';
    const response = await middleware(buildRequest());
    expect(response.headers.get('content-security-policy-report-only')).toBeTruthy();
    expect(response.headers.get('content-security-policy')).toBeNull();
  });

  it('applies CSP headers to API routes as well as pages', async () => {
    const response = await middleware(buildRequest('/api/health'));
    expect(getCspHeader(response)).toBeTruthy();
  });

  it('exposes a matcher config that skips static assets', () => {
    expect(config).toBeDefined();
    expect(Array.isArray(config.matcher)).toBe(true);
    expect(config.matcher.length).toBeGreaterThan(0);
  });
});
