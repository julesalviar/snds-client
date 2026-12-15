import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { provideTestDefaults } from '../../../testing/test-providers';
import { HttpService } from './http.service';
import { TenantService } from '../../config/tenant.service';
import { API_TENANT_OVERRIDE } from '../../config/api-tenant.token';
import { Tenant } from '../../config/tenants.enum';
import { TokenHolder } from '../../auth/token-holder';

/** Unsigned JWT with the given expiry; TokenHolder only decodes `exp`. */
function fakeJwt(expSeconds: number): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ exp: expSeconds })}.sig`;
}

describe('HttpService', () => {
  let httpMock: HttpTestingController;
  let tenantService: jasmine.SpyObj<TenantService>;

  function setup(apiTenantOverride?: string): HttpService {
    tenantService = jasmine.createSpyObj('TenantService', ['getCurrentDomainTenant']);
    tenantService.getCurrentDomainTenant.and.returnValue(Tenant.GENSAN);
    TestBed.configureTestingModule({
      providers: [
        provideTestDefaults(),
        { provide: TenantService, useValue: tenantService },
        { provide: API_TENANT_OVERRIDE, useValue: apiTenantOverride },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    return TestBed.inject(HttpService);
  }

  afterEach(() => {
    httpMock.verify();
    TokenHolder.clear();
  });

  describe('tenant header', () => {
    it('sends the hostname tenant when the build sets no override', () => {
      setup(undefined).get('/api/schools').subscribe();
      const req = httpMock.expectOne('/api/schools');
      expect(req.request.headers.get('tenant')).toBe('gensan');
      req.flush({});
    });

    it('sends the build override instead of the hostname tenant (e2e build)', () => {
      setup('e2e').get('/api/schools').subscribe();
      const req = httpMock.expectOne('/api/schools');
      expect(req.request.headers.get('tenant')).toBe('e2e');
      expect(tenantService.getCurrentDomainTenant).not.toHaveBeenCalled();
      req.flush({});
    });

    it('applies the override to file uploads too', () => {
      setup('e2e').uploadFile('/api/upload', new FormData()).subscribe();
      const req = httpMock.expectOne('/api/upload');
      expect(req.request.headers.get('tenant')).toBe('e2e');
      expect(req.request.headers.has('Content-Type')).toBeFalse();
      req.flush({});
    });

    it('defaults the override to undefined outside the e2e build', () => {
      TestBed.configureTestingModule({ providers: [provideTestDefaults()] });
      expect(TestBed.inject(API_TENANT_OVERRIDE)).toBeUndefined();
    });
  });

  describe('request options', () => {
    it('sends JSON headers and credentials on every verb', () => {
      const service = setup();
      service.post('/p', { a: 1 }).subscribe();
      service.put('/u', {}).subscribe();
      service.patch('/pa', {}).subscribe();
      service.delete('/d').subscribe();
      for (const url of ['/p', '/u', '/pa', '/d']) {
        const req = httpMock.expectOne(url);
        expect(req.request.withCredentials).toBeTrue();
        expect(req.request.headers.get('Content-Type')).toBe('application/json');
        expect(req.request.headers.get('tenant')).toBe('gensan');
        req.flush({});
      }
    });

    it('adds extra headers on POST', () => {
      setup().post('/p', {}, { 'X-Trace': 'abc' }).subscribe();
      const req = httpMock.expectOne('/p');
      expect(req.request.headers.get('X-Trace')).toBe('abc');
      req.flush({});
    });

    it('adds the bearer token, except on auth bootstrap URLs', () => {
      const token = fakeJwt(Math.floor(Date.now() / 1000) + 3600);
      TokenHolder.setSessionToken(token);
      const service = setup();
      service.get('/api/schools').subscribe();
      service.post('/auth/refresh', {}).subscribe();
      const normal = httpMock.expectOne('/api/schools');
      const bootstrap = httpMock.expectOne('/auth/refresh');
      expect(normal.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
      expect(bootstrap.request.headers.has('Authorization')).toBeFalse();
      normal.flush({});
      bootstrap.flush({});
    });

    it('sends no Authorization header without a valid token', () => {
      TokenHolder.setSessionToken(fakeJwt(Math.floor(Date.now() / 1000) - 60));
      setup().get('/api/schools').subscribe();
      const req = httpMock.expectOne('/api/schools');
      expect(req.request.headers.has('Authorization')).toBeFalse();
      req.flush({});
    });
  });

  it('handleError rethrows the error', (done) => {
    spyOn(console, 'error');
    const error = { status: 500, statusText: 'Server Error' };
    setup().handleError(error).subscribe({ error: (e) => { expect(e).toBe(error); done(); } });
  });
});
