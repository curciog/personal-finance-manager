import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RegisterPage } from './register.page';

describe('RegisterPage', () => {
  let page: RegisterPage;
  let api: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    page = TestBed.createComponent(RegisterPage).componentInstance;
    api = TestBed.inject(HttpTestingController);
  });

  afterEach(() => api.verify());

  it('sends only one request when submitted twice', () => {
    page.form.setValue({ name: 'Test User', email: 'test@example.com', password: 'password123' });
    page.submit();
    page.submit();

    api.expectOne('/api/v1/auth/register');
  });
});