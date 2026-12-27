import { registerLocaleData } from '@angular/common';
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
// How money, numbers and dates are written, on every screen. The tests use it too.
export const localeProvider = { provide: LOCALE_ID, useValue: 'pt-BR' };

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    localeProvider,
    provideRouter(routes),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    provideHttpClient(withInterceptors([authInterceptor, sessionLockInterceptor])),
  ],
};
