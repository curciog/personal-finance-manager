import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, TitleStrategy } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/http/auth.interceptor';
import { sessionLockInterceptor } from './core/http/session-lock.interceptor';
import { PageTitleStrategy } from './core/page-title.strategy';

// Angular brings only en-US by itself. These are the data of Portuguese, the Brazilian way.
registerLocaleData(localePt);
// How money, numbers and dates are written, on every screen. The tests use them too.
export const localeProviders = [
  { provide: LOCALE_ID, useValue: 'pt-BR' },
  // 27/12/2026. The default, 27 de dez. de 2026, is too long for the lists.
  { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { dateFormat: 'dd/MM/yyyy' } },
];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    ...localeProviders,
    provideRouter(routes),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    provideHttpClient(withInterceptors([authInterceptor, sessionLockInterceptor])),
  ],
};
