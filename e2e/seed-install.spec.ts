import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { installSeed, seedProblems } from './full/db';

// installSeed replaces e2e/seed with a freshly generated seed only when the new
// one is complete, so a failed or partial `docker cp` never leaves the repo without a seed.
let root: string;

test.beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'snds-seed-install-'));
});

test.afterEach(() => rmSync(root, { recursive: true, force: true }));

function writeSeed(dir: string, marker: string, options: { skip?: string } = {}) {
  const manifest = { generatedAt: marker, tenantSourceDb: 'snds_dev', sharedSourceDb: 'snds', tenant: { aips: 1 }, shared: { tenants: 1 } };
  mkdirSync(join(dir, 'tenant'), { recursive: true });
  mkdirSync(join(dir, 'shared'), { recursive: true });
  const files: Record<string, string> = {
    'manifest.json': JSON.stringify(manifest),
    'accounts.json': '{}',
    'tenant/aips.json': '[]',
    'shared/tenants.json': '[]',
  };
  for (const [file, content] of Object.entries(files)) {
    if (file !== options.skip) writeFileSync(join(dir, file), content);
  }
}

const markerOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).generatedAt;

test.describe('installSeed', () => {
  test('replaces the seed with a complete staged seed', () => {
    const [staging, target] = [join(root, 'staging'), join(root, 'seed')];
    writeSeed(target, 'old');
    writeFileSync(join(target, 'stale.json'), '[]');
    writeSeed(staging, 'new');

    expect(installSeed(staging, target).generatedAt).toBe('new');
    expect(markerOf(target)).toBe('new');
    expect(existsSync(join(target, 'stale.json'))).toBe(false);
    expect(existsSync(staging)).toBe(false);
  });

  test('installs when there was no seed before', () => {
    const [staging, target] = [join(root, 'staging'), join(root, 'seed')];
    writeSeed(staging, 'new');
    installSeed(staging, target);
    expect(markerOf(target)).toBe('new');
  });

  test('regression: an empty staging folder (failed copy) leaves the existing seed in place', () => {
    const [staging, target] = [join(root, 'staging'), join(root, 'seed')];
    writeSeed(target, 'old');
    mkdirSync(staging);

    expect(() => installSeed(staging, target)).toThrow(/left unchanged/);
    expect(markerOf(target)).toBe('old');
  });

  test('regression: a partial copy (collection file missing) leaves the existing seed in place', () => {
    const [staging, target] = [join(root, 'staging'), join(root, 'seed')];
    writeSeed(target, 'old');
    writeSeed(staging, 'new', { skip: 'tenant/aips.json' });

    expect(() => installSeed(staging, target)).toThrow(/tenant\/aips\.json missing/);
    expect(markerOf(target)).toBe('old');
  });

  test('reports each missing part of an incomplete seed', () => {
    const dir = join(root, 'seed');
    writeSeed(dir, 'x', { skip: 'accounts.json' });
    expect(seedProblems(dir)).toEqual(['accounts.json missing']);
    expect(seedProblems(join(root, 'nowhere'))).toEqual(['manifest.json missing or unreadable']);
    writeSeed(join(root, 'bad'), 'x');
    writeFileSync(join(root, 'bad', 'manifest.json'), '{not json');
    expect(seedProblems(join(root, 'bad'))).toEqual(['manifest.json missing or unreadable']);
  });

  test('the committed seed is complete', () => {
    expect(seedProblems('e2e/seed')).toEqual([]);
  });
});
