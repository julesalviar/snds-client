import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { environment } from '../src/environments/environment';
import { environment as e2eEnvironment } from '../src/environments/environment.e2e';
import { environment as prodEnvironment } from '../src/environments/environment.prod';
import { E2E_API_URL, E2E_TENANT } from './full/config';
import { unexpectedDatabases } from './full/db';
import { outboundLocalPorts, parseDockerPs, servesMongoOnPort } from './full/preflight';

// Pure helpers behind the full-stack preflight. No browser, Docker or backend needed.
test.describe('preflight helpers', () => {
  const ps = [
    'snds-e2e-mongo\tmongo:7.0\t127.0.0.1:27018->27017/tcp',
    'dev-mongo\tmongo:latest\t0.0.0.0:27017->27017/tcp, :::27017->27017/tcp',
    'web\tnginx:1.27\t0.0.0.0:8080->80/tcp',
    'other\tmongo-express\t0.0.0.0:27018->8081/tcp',
  ].join('\n');

  test('parses docker ps output', () => {
    expect(parseDockerPs(ps).map((c) => c.name)).toEqual(['snds-e2e-mongo', 'dev-mongo', 'web', 'other']);
    expect(parseDockerPs('')).toEqual([]);
  });

  test('matches a mongo image publishing the port', () => {
    const [e2e, dev, web, express] = parseDockerPs(ps);
    expect(servesMongoOnPort(e2e, 27018)).toBe(true);
    expect(servesMongoOnPort(e2e, 27017)).toBe(false);
    expect(servesMongoOnPort(dev, 27017)).toBe(true);
    expect(servesMongoOnPort(web, 8080)).toBe(false);
    // mongo-express is not a mongo server image.
    expect(servesMongoOnPort(express, 27018)).toBe(false);
  });

  test('flags databases that do not belong on the e2e server', () => {
    expect(unexpectedDatabases(['admin', 'config', 'local', 'snds', 'snds_e2e'])).toEqual([]);
    expect(unexpectedDatabases(['admin', 'snds', 'snds_dev', 'snds_e2e', 'diabetessupport'])).toEqual([
      'snds_dev',
      'diabetessupport',
    ]);
  });

  test('lists only outbound local connections of the backend', () => {
    const lsof = [
      'COMMAND   PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME',
      'node    58412 user   21u  IPv4 0x1      0t0  TCP 127.0.0.1:51001->127.0.0.1:27018 (ESTABLISHED)',
      'node    58412 user   22u  IPv4 0x2      0t0  TCP 127.0.0.1:51002->127.0.0.1:27018 (ESTABLISHED)',
      // A client (the CORS probe) connected INTO the backend on 3001: ignored.
      'node    58412 user   30u  IPv6 0x3      0t0  TCP [::1]:3001->[::1]:58990 (ESTABLISHED)',
      'node    58412 user   31u  IPv4 0x4      0t0  TCP 127.0.0.1:3001->127.0.0.1:58991 (ESTABLISHED)',
    ].join('\n');
    expect(outboundLocalPorts(lsof, 3001)).toEqual([27018]);
    // A connection to the dev Mongo would show up.
    expect(outboundLocalPorts(`${lsof}\nnode 58412 user 40u IPv4 0x5 0t0 TCP 127.0.0.1:51003->127.0.0.1:27017 (ESTABLISHED)`, 3001)).toEqual([27017, 27018]);
    expect(outboundLocalPorts('', 3001)).toEqual([]);
  });
});

// The e2e build serves src/index.e2e.html so the CSP lets the app reach the e2e API.
// It must stay identical to src/index.html apart from that one origin.
test('e2e index.html matches index.html except the CSP API origin', () => {
  const prod = readFileSync('src/index.html', 'utf8');
  const e2e = readFileSync('src/index.e2e.html', 'utf8');
  expect(prod).toContain(`connect-src 'self' ${environment.API_URL} `);
  expect(e2e).toBe(prod.replace(environment.API_URL, E2E_API_URL));
});

// The e2e build reads the API URL at build time, so it must match the backend port the suite uses.
test('environment.e2e.ts points at the e2e backend', () => {
  expect(e2eEnvironment.API_URL).toBe(E2E_API_URL);
});

// The e2e tenant lives in the e2e build only; production and dev resolve the tenant from the hostname.
test('only the e2e build overrides the API tenant', () => {
  expect(e2eEnvironment.API_TENANT).toBe(E2E_TENANT);
  expect(environment.API_TENANT).toBeUndefined();
  expect(prodEnvironment.API_TENANT).toBeUndefined();
});
