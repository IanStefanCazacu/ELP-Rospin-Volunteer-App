import { describe, expect, it } from 'vitest';
import { allowedRequestOrigin } from '../same-origin.ts';
import { isLocalNetworkHostname } from '../config.ts';

const APP = 'http://localhost:3000';
const h = (o: Record<string, string>) => new Headers(o);

describe('auth POSTs from other devices on the same network', () => {
  it('accepts APP_ORIGIN and the local-network address the browser actually used', () => {
    expect(allowedRequestOrigin(h({ origin: APP, host: 'localhost:3000' }), APP)).toBe(APP);
    expect(allowedRequestOrigin(h({ origin: 'http://192.168.1.20:3000', host: '192.168.1.20:3000' }), APP)).toBe('http://192.168.1.20:3000');
    expect(allowedRequestOrigin(h({ origin: 'http://10.11.13.44:3000', host: '10.11.13.44:3000' }), APP)).toBe('http://10.11.13.44:3000');
    expect(allowedRequestOrigin(h({ origin: 'http://my-laptop.local:3000', host: 'my-laptop.local:3000' }), APP)).toBe('http://my-laptop.local:3000');
    expect(allowedRequestOrigin(h({ 'sec-fetch-site': 'same-origin', host: '192.168.1.20:3000' }), APP)).toBe('http://192.168.1.20:3000');
  });
  it('refuses other sites, public names pointed at this computer, mismatched hosts and missing proof', () => {
    expect(allowedRequestOrigin(h({ origin: 'https://evil.example', host: 'localhost:3000' }), APP)).toBeNull();
    expect(allowedRequestOrigin(h({ origin: 'http://evil.example:3000', host: 'evil.example:3000' }), APP)).toBeNull(); // DNS rebinding
    expect(allowedRequestOrigin(h({ origin: 'http://192.168.1.99:3000', host: '192.168.1.20:3000' }), APP)).toBeNull();
    expect(allowedRequestOrigin(h({ origin: 'http://192.168.1.20:3000' }), APP)).toBeNull();
    expect(allowedRequestOrigin(h({ origin: 'null', host: 'localhost:3000' }), APP)).toBeNull();
    expect(allowedRequestOrigin(h({ host: '192.168.1.20:3000' }), APP)).toBeNull();
    expect(allowedRequestOrigin(h({ 'sec-fetch-site': 'cross-site', host: 'localhost:3000' }), APP)).toBeNull();
  });
  it('a real deployment keeps working only on its own address', () => {
    const prod = 'https://blueline.rospin.org';
    expect(allowedRequestOrigin(h({ origin: prod, host: 'blueline.rospin.org' }), prod)).toBe(prod);
    expect(allowedRequestOrigin(h({ origin: 'https://other.rospin.org', host: 'other.rospin.org' }), prod)).toBeNull();
  });
  it('local-network host names', () => {
    for (const ok of ['localhost', '127.0.0.1', '10.0.0.5', '172.16.0.1', '192.168.0.10', 'pc-ana', 'pc-ana.local', '[fd00::1]']) expect(isLocalNetworkHostname(ok), ok).toBe(true);
    for (const no of ['example.com', 'blueline.rospin.org', '8.8.8.8', '172.32.0.1', '']) expect(isLocalNetworkHostname(no), no).toBe(false);
  });
});
