import { Location } from '@angular/common';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { fakeScreen } from './shared/screen.fake';

// Waits, because the router loads the pages before they ask for anything.
export const request = (url: string): Promise<TestRequest> =>
  vi.waitFor(() => TestBed.inject(HttpTestingController).expectOne((asked) => asked.url === url));

// The whole app at an address, on the screen given, with the session restored.
export async function openApp(
  url: string,
  screen: ReturnType<typeof fakeScreen>,
): Promise<ComponentFixture<App>> {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, provideHttpClientTesting(), screen.provider],
  });
  TestBed.inject(Location).go(url);
  const fixture = TestBed.createComponent(App);
  TestBed.inject(Router).initialNavigation();
  (await request('/api/v1/auth/refresh')).flush({ accessToken: 'token' });
  (await request('/api/v1/users/me')).flush({ id: '1', name: 'Ana', email: 'ana@example.com' });
  return fixture;
}
