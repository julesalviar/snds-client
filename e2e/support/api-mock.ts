import { Page, Route } from '@playwright/test';
import { environment } from '../../src/environments/environment';

/** Base URL of the API the dev build calls (the mocked suite serves the dev build). */
export const API_URL = environment.API_URL;

export type Role =
  | 'divisionAdmin'
  | 'officeAdmin'
  | 'officeAdminAssistant'
  | 'programHolder'
  | 'schoolAdmin'
  | 'stakeholder'
  | 'systemAdmin';

export interface MockUser {
  activeRole: Role;
  roles?: Role[];
  username?: string;
  name?: string;
  emailVerified?: boolean;
}

/** Overrides for specific API paths, e.g. { '/admin/contribution-categories': [] }. */
export type ApiOverrides = Record<string, unknown | ((route: Route) => Promise<void>)>;

function base64Url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/**
 * Builds an unsigned JWT the client accepts. The client only decodes the payload
 * (exp, activeRole, emailVerified); it never verifies the signature.
 */
export function fakeJwt(user: MockUser): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iat: now,
    exp: now + 60 * 60,
    username: user.username ?? `${user.activeRole}@example.test`,
    name: user.name ?? 'E2E User',
    role: user.activeRole,
    activeRole: user.activeRole,
    roles: user.roles ?? [user.activeRole],
    sub: 'e2e-user',
    userId: 'e2e-user',
    ...(user.emailVerified === undefined ? {} : { emailVerified: user.emailVerified }),
  };
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url(payload)}.signature`;
}

/**
 * Mocks every API call. `/auth/refresh` logs the given user in (or returns 401 when
 * `user` is null); paths in `overrides` return their value; everything else returns `{}`.
 * Call before `page.goto`.
 */
export async function mockApi(
  page: Page,
  user: MockUser | null,
  overrides: ApiOverrides = {},
): Promise<void> {
  await page.route(`${API_URL}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;

    if (path === '/auth/refresh') {
      if (!user) {
        await route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
        return;
      }
      await route.fulfill({
        json: { authenticated: true, access_token: fakeJwt(user) },
      });
      return;
    }

    if (path in overrides) {
      const override = overrides[path];
      if (typeof override === 'function') {
        await (override as (r: Route) => Promise<void>)(route);
      } else {
        await route.fulfill({ json: override });
      }
      return;
    }

    await route.fulfill({ json: {} });
  });
}
