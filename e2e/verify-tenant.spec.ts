import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { verifyTenant } from './full/preflight';

// verifyTenant calls GET /widgets/health with the e2e tenant header. On the real
// backend the tenant middleware runs first (401 "Tenant not found" for an unknown
// tenant), then JwtAuthGuard rejects the token-less call (401 "Unauthorized").
// Only that second reply proves the tenant was accepted.
let server: Server;
let reply: { status: number; body: string };
let apiUrl: string;

test.beforeAll(async () => {
  server = createServer((_req, res) => {
    res.writeHead(reply.status, { 'Content-Type': 'application/json' });
    res.end(reply.body);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(() => new Promise<void>((done) => server.close(() => done())));

const json = (status: number, message: string) => ({ status, body: JSON.stringify({ statusCode: status, message }) });

test.describe('verifyTenant', () => {
  test('passes when the auth guard rejects the call (tenant accepted)', async () => {
    reply = json(401, 'Unauthorized');
    expect((await verifyTenant(1, apiUrl)).ok).toBe(true);
  });

  test('fails when the backend rejects the tenant', async () => {
    reply = json(401, 'Tenant not found');
    const result = await verifyTenant(1, apiUrl);
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('rejects tenant');
  });

  test('regression: a 500 from the backend fails the check', async () => {
    reply = json(500, 'Internal server error');
    const result = await verifyTenant(1, apiUrl);
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('500');
  });

  test('regression: a 404 (route missing) fails the check', async () => {
    reply = json(404, 'Cannot GET /widgets/health');
    expect((await verifyTenant(1, apiUrl)).ok).toBe(false);
  });

  test('regression: a 401 with an unexpected message fails the check', async () => {
    reply = json(401, 'Token expired');
    expect((await verifyTenant(1, apiUrl)).ok).toBe(false);
  });

  test('regression: a non-JSON reply fails the check', async () => {
    reply = { status: 200, body: '<html>proxy page</html>' };
    expect((await verifyTenant(1, apiUrl)).ok).toBe(false);
  });

  test('fails after retries when the backend is unreachable', async () => {
    const result = await verifyTenant(1, 'http://127.0.0.1:1');
    expect(result.ok).toBe(false);
  });
});
