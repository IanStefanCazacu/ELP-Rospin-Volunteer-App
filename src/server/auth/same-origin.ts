import { isLocalNetworkHostname } from './config.ts';

/**
 * CSRF check for state-changing auth POSTs: the Origin header must equal APP_ORIGIN; without an
 * Origin header, only a browser-asserted `Sec-Fetch-Site: same-origin` is accepted.
 */
export function isSameOriginRequest(headers: Headers, appOrigin: string): boolean {
  const origin = headers.get('origin');
  if (origin !== null) return origin === appOrigin;
  return headers.get('sec-fetch-site') === 'same-origin';
}

/**
 * The origin a same-origin auth POST came from, or null to refuse it. APP_ORIGIN is always
 * accepted. So the app also works from other devices on the same network (http://192.168.x.y:3000),
 * the address the browser actually used is accepted too when it is a local-network host
 * (isLocalNetworkHostname) and the browser's Origin matches the Host it connected to. A public host
 * name never qualifies this way, so a website cannot pass the check by pointing its domain at this
 * computer. Responses should redirect to the returned origin, keeping the person on their address.
 */
export function allowedRequestOrigin(headers: Headers, appOrigin: string): string | null {
  const origin = headers.get('origin');
  const host = headers.get('host')?.toLowerCase() ?? null;
  if (origin === null) {
    if (headers.get('sec-fetch-site') !== 'same-origin') return null;
    if (host && host !== new URL(appOrigin).host && isLocalNetworkHostname(hostOnly(host))) return `${new URL(appOrigin).protocol}//${host}`;
    return appOrigin;
  }
  if (origin === appOrigin) return appOrigin;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return null; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (host === null || parsed.host !== host || !isLocalNetworkHostname(parsed.hostname)) return null;
  return parsed.origin;
}

const hostOnly = (host: string) => (host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]);
