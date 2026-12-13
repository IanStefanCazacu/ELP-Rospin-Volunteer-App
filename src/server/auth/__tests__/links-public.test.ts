import { describe, expect, it } from 'vitest';
import { linksArePublic } from '../config.ts';

describe('links added to LinkedIn work for other people only on a public https address', () => {
  it('public https hosts', () => {
    for (const o of ['https://blueline.rospin.org', 'https://app.example.com:8443', 'https://8.8.8.8']) expect(linksArePublic(o), o).toBe(true);
  });
  it('local, private or plain http', () => {
    for (const o of ['http://localhost:3000', 'https://localhost', 'https://app.localhost', 'http://blueline.rospin.org',
      'https://127.0.0.1', 'https://10.11.13.44:3000', 'https://192.168.1.20', 'https://172.20.0.5', 'https://169.254.1.1',
      'https://my-laptop.local', 'https://[::1]:3000', 'https://[fd12:3456::1]']) expect(linksArePublic(o), o).toBe(false);
    expect(linksArePublic(null)).toBe(false);
  });
});
