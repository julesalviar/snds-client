import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { SafeUrlPipe } from './safe-url.pipe';

@Component({
  imports: [SafeUrlPipe],
  template: `<iframe [src]="url | safeUrl"></iframe>`,
})
class IframeHostComponent {
  url = '';
}

describe('SafeUrlPipe', () => {
  let pipe: SafeUrlPipe;
  let sanitizer: DomSanitizer;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [IframeHostComponent] });
    sanitizer = TestBed.inject(DomSanitizer);
    pipe = TestBed.runInInjectionContext(() => new SafeUrlPipe(sanitizer));
  });

  it('trusts an https URL on an allowed host', () => {
    const spy = spyOn(sanitizer, 'bypassSecurityTrustResourceUrl').and.callThrough();

    pipe.transform('https://www.google.com/maps/embed?pb=abc');

    expect(spy).toHaveBeenCalledWith('https://www.google.com/maps/embed?pb=abc');
  });

  it('allows subdomains of allowed hosts', () => {
    const spy = spyOn(sanitizer, 'bypassSecurityTrustResourceUrl').and.callThrough();

    pipe.transform('https://maps.openstreetmap.org/export/embed.html');

    expect(spy).toHaveBeenCalledWith('https://maps.openstreetmap.org/export/embed.html');
  });

  for (const [label, url] of [
    ['empty', ''],
    ['not https', 'http://www.google.com/maps'],
    ['a disallowed host', 'https://evil.example.com/page'],
    ['a look-alike host', 'https://google.com.evil.example/page'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['malformed', 'not a url'],
  ]) {
    it(`falls back to about:blank when the URL is ${label}`, () => {
      const spy = spyOn(sanitizer, 'bypassSecurityTrustResourceUrl').and.callThrough();

      pipe.transform(url);

      expect(spy).toHaveBeenCalledOnceWith('about:blank');
    });
  }

  it('regression: an empty or blocked URL in an iframe [src] does not throw NG0904', () => {
    const fixture = TestBed.createComponent(IframeHostComponent);

    fixture.componentInstance.url = '';
    expect(() => fixture.detectChanges()).not.toThrow();

    fixture.componentInstance.url = 'https://evil.example.com/page';
    expect(() => fixture.detectChanges()).not.toThrow();

    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe.getAttribute('src')).toBe('about:blank');
  });
});
