import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { AuthGuard } from '../../auth/auth.guard';
import { AuthService } from '../../auth/auth.service';
import { API_ENDPOINT } from '../../common/api-endpoints';
import { ContributionCategory } from '../../common/model/contribution-catalog.model';
import { TenantService } from '../../config/tenant.service';
import { UserType } from '../../registration/user-type.enum';
import { ManageContributionCatalogComponent } from './manage-contribution-catalog.component';

/**
 * End-to-end integration flow verifying AuthGuard role enforcement,
 * ContributionCatalogService HTTP round-trips, and UI state updates.
 */
describe('Menu of Needs Admin Flow (Integration)', () => {
  let httpMock: HttpTestingController;
  let routerSpy: jasmine.SpyObj<Router>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let guard: AuthGuard;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    authServiceSpy = jasmine.createSpyObj('AuthService', [
      'isLoggedIn',
      'isEmailVerifiedForAccess',
      'logout',
      'getActiveRole',
    ]);
    authServiceSpy.isLoggedIn.and.returnValue(true);
    authServiceSpy.isEmailVerifiedForAccess.and.returnValue(true);

    const tenantServiceSpy = jasmine.createSpyObj('TenantService', ['getCurrentDomainTenant']);
    tenantServiceSpy.getCurrentDomainTenant.and.returnValue('gensan');

    await TestBed.configureTestingModule({
      imports: [ManageContributionCatalogComponent, NoopAnimationsModule],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: TenantService, useValue: tenantServiceSpy },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    guard = TestBed.inject(AuthGuard);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function createSystemAdminRoute(): ActivatedRouteSnapshot {
    const root = { data: {} } as ActivatedRouteSnapshot;
    const parent = { data: { roleType: UserType.SystemAdmin } } as unknown as ActivatedRouteSnapshot;
    const child = { data: {}, pathFromRoot: [root, parent] } as unknown as ActivatedRouteSnapshot;
    return child;
  }

  it('allows SystemAdmin and blocks non-SystemAdmin roles via AuthGuard', () => {
    const route = createSystemAdminRoute();
    const state = { url: '/system-admin/contribution-catalog' } as RouterStateSnapshot;

    authServiceSpy.getActiveRole.and.returnValue(UserType.SystemAdmin);
    expect(guard.canActivateChild(route, state)).toBe(true);

    authServiceSpy.getActiveRole.and.returnValue(UserType.SchoolAdmin);
    expect(guard.canActivateChild(route, state)).toBe(false);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('loads catalog over HTTP and renders categories in DOM', async () => {
    const fixture = TestBed.createComponent(ManageContributionCatalogComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne(`${API_ENDPOINT.contributionCategories}?includeInactive=true`);
    expect(req.request.method).toBe('GET');

    const payload: ContributionCategory[] = [
      {
        _id: 'cat-100',
        code: 'FURNITURE',
        name: 'FURNITURE',
        order: 0,
        active: true,
        items: [{ _id: 'item-100', code: 'DESK', name: 'Desk', order: 0, active: true }],
      },
    ];
    req.flush(payload);
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('FURNITURE');
    expect(text).toContain('Desk');
  });
});

