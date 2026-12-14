import { EnvironmentProviders, Provider } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

export interface TestDefaultsOptions {
  /** Value injected as MAT_DIALOG_DATA (defaults to `{}`). */
  dialogData?: unknown;
}

/**
 * Baseline providers for component/service specs:
 * - HttpClient backed by HttpTestingController (no real requests leave the test),
 * - an empty router (gives ActivatedRoute, Router, RouterLink),
 * - noop animations,
 * - a MatDialogRef stub and MAT_DIALOG_DATA for dialog components.
 *
 * Add spec-specific mocks after it; later providers override earlier ones:
 *   providers: [provideTestDefaults(), { provide: SchoolService, useValue: mock }]
 */
export function provideTestDefaults(
  options: TestDefaultsOptions = {},
): Array<Provider | EnvironmentProviders> {
  return [
    provideHttpClient(),
    provideHttpClientTesting(),
    provideRouter([]),
    provideNoopAnimations(),
    {
      provide: MatDialogRef,
      useValue: jasmine.createSpyObj('MatDialogRef', ['close', 'afterClosed', 'updateSize'], {
        componentInstance: {},
      }),
    },
    { provide: MAT_DIALOG_DATA, useValue: options.dialogData ?? {} },
  ];
}
