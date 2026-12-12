/**
 * CSRF check for state-changing auth POSTs: the Origin header must equal APP_ORIGIN; without an
 * Origin header, only a browser-asserted `Sec-Fetch-Site: same-origin` is accepted.
 */
export function isSameOriginRequest(headers: Headers, appOrigin: string): boolean {
  const origin = headers.get('origin');
  if (origin !== null) return origin === appOrigin;
  return headers.get('sec-fetch-site') === 'same-origin';
}
