import {
  HttpContext,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, Observable, switchMap, throwError } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { signInSessionExpiredQueryParams } from '../../auth/sign-in-session.util';
import { AUTH_RETRY_CONTEXT } from '../../auth/auth-retry.context';
import { isAuthBootstrapUrl } from '../../auth/auth-bootstrap.util';
import { TokenHolder } from '../../auth/token-holder';

function isAuthBootstrapRequest(url: string): boolean {
  return isAuthBootstrapUrl(url);
}

function handleSessionExpired(
  authService: AuthService,
  router: Router,
): void {
  authService.clearSession();
  const onSignIn = router.url.split(/[?#]/)[0] === '/sign-in';
  if (!onSignIn) {
    void router.navigate(['/sign-in'], {
      queryParams: signInSessionExpiredQueryParams(),
    });
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // The original request and its single retry go through the same error handling.
  const send = (request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> =>
    next(request).pipe(catchError((error: HttpErrorResponse) => handleError(request, error)));

  const handleError = (
    request: HttpRequest<unknown>,
    error: HttpErrorResponse,
  ): Observable<HttpEvent<unknown>> => {
    if (error.status !== 401 || isAuthBootstrapRequest(request.url)) {
      return throwError(() => error);
    }

    // The retry already carried a fresh token: a second 401 means the session is gone.
    if (request.context.get(AUTH_RETRY_CONTEXT)) {
      handleSessionExpired(authService, router);
      return throwError(() => error);
    }

    return authService.refreshSession({ force: true }).pipe(
      switchMap((refreshed) => {
        if (!refreshed) {
          handleSessionExpired(authService, router);
          return throwError(() => error);
        }

        const token = TokenHolder.getToken();
        const headers: Record<string, string> = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        return send(
          request.clone({
            context: new HttpContext().set(AUTH_RETRY_CONTEXT, true),
            setHeaders: headers,
          }),
        );
      }),
    );
  };

  return send(req);
};
