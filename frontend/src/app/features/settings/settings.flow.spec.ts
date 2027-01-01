import { Location } from '@angular/common';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from '../../app';
import { appConfig } from '../../app.config';
import { AuthService } from '../../core/auth/auth.service';

// The settings inside the whole app, where the interceptor and the guards can end the session.
describe('changing the password in the app', () => {
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    api = TestBed.inject(HttpTestingController);
  });

  // Waits, because the router loads the pages before they ask for anything.
  const request = (url: string): Promise<TestRequest> => vi.waitFor(() => api.expectOne(url));

  it('stays signed in and on the screen when the current password is wrong', async () => {
    TestBed.inject(Location).go('/settings');
    const fixture = TestBed.createComponent(App);
    const element: HTMLElement = fixture.nativeElement;
    TestBed.inject(Router).initialNavigation();
    (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
    (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
    await vi.waitFor(() => expect(element.querySelector('app-settings-page form')).not.toBeNull());
    // The menu shows the balances.
    (await request('/api/v1/accounts')).flush([]);

    const type = (control: string, value: string): void => {
      const input = element.querySelector<HTMLInputElement>(`[formcontrolname="${control}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    type('currentPassword', 'wrong-password');
    type('newPassword', 'Another-passphrase-7');
    type('confirmation', 'Another-passphrase-7');
    element.querySelector('app-settings-page form')!.dispatchEvent(new Event('submit'));

    const change = await request('/api/v1/users/me/password');
    expect(change.request.headers.get('Authorization')).toBe('Bearer token');
    change.flush(
      { errors: [{ field: 'currentPassword', message: 'is incorrect' }] },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();

    expect(element.querySelector('mat-error')?.textContent?.trim()).toBe(
      'A senha atual não confere. Tente de novo.',
    );
    expect(TestBed.inject(Router).url).toBe('/settings');
    expect(TestBed.inject(AuthService).accessToken).toBe('token');
    expect(element.querySelector('app-sidebar')).not.toBeNull();
    // No attempt to renew the session, nor any other request.
    api.verify();
  });
});
