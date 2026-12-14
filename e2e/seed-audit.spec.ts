import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { TEST_PASSWORD, TEST_PASSWORD_HASH } from './full/db';

/**
 * Personal-data guard for the committed seed (e2e/seed). Runs with every `npm run e2e`.
 *
 * Failures report COUNTS and file names only, never the offending values, so a
 * failing run never prints real personal data to a terminal or CI log.
 * If this fails after `npm run e2e:db -- generate`, fix the generator
 * (e2e/full/mongo/generate.mongosh.js), not this test.
 */
const SEED_DIR = join(process.cwd(), 'e2e/seed');

function seedFiles(dir = SEED_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? seedFiles(join(dir, e.name)) : e.name.endsWith('.json') ? [join(dir, e.name)] : [],
  );
}

/** Number of matches per seed file (relative path), files without matches left out. */
function countMatches(pattern: RegExp, keep: (match: string) => boolean = () => true): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of seedFiles()) {
    const n = (readFileSync(file, 'utf8').match(pattern) ?? []).filter(keep).length;
    if (n) counts[file.slice(SEED_DIR.length + 1)] = n;
  }
  return counts;
}

/** Values of string fields with one of these names, across the seed data (accounts.json excluded). */
function fieldValues(names: string[]): string[] {
  const re = new RegExp(`"(?:${names.join('|')})"\\s*:\\s*"([^"]*)"`, 'g');
  return seedFiles()
    .filter((f) => !f.endsWith('accounts.json')) // lists the plain test password on purpose
    .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(re)].map((m) => m[1]));
}

const PLACEHOLDER_PHONE = '09000000000';
const PLACEHOLDER_LANDLINE = '(083) 000 0000';

test.describe('seed personal-data audit', () => {
  test('the seed exists', () => {
    expect(seedFiles().length).toBeGreaterThan(0);
  });

  test('only test-domain email addresses', () => {
    const outside = countMatches(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => !/@(e2e|example)\.test$/i.test(m));
    expect(outside, 'emails outside @e2e.test / @example.test (counts per file)').toEqual({});
  });

  test('no Philippine mobile numbers other than the placeholder', () => {
    const phones = countMatches(/(?:\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}/g, (m) => m.replace(/\D/g, '') !== PLACEHOLDER_PHONE);
    expect(phones, 'phone-like numbers that are not the placeholder (counts per file)').toEqual({});
  });

  test('contact number fields hold placeholders only', () => {
    const real = fieldValues(['contactNumber', 'mobile', 'landline']).filter(
      (v) => v !== '' && v !== PLACEHOLDER_PHONE && v !== PLACEHOLDER_LANDLINE,
    );
    expect(real.length, 'contact numbers that are not placeholders').toBe(0);
  });

  test('no tokens or secrets with values', () => {
    const fields = [
      'refreshToken', 'accessToken', 'emailConfirmationToken', 'passwordResetToken',
      'verificationToken', 'apiKey', 'secret', 'avatarUrl',
    ];
    const withValues = fieldValues(fields).filter((v) => v !== '');
    expect(withValues.length, `non-empty ${fields.join('/')} fields`).toBe(0);
  });

  test('every user has the shared test password', () => {
    const passwords = fieldValues(['password']);
    expect(passwords.length).toBeGreaterThan(0);
    expect(passwords.filter((p) => p !== TEST_PASSWORD_HASH).length, 'passwords other than the test hash').toBe(0);
  });

  test('accounts.json lists the shared test password', () => {
    const accounts = JSON.parse(readFileSync(join(SEED_DIR, 'accounts.json'), 'utf8')) as { password: string };
    expect(accounts.password).toBe(TEST_PASSWORD);
  });
});
