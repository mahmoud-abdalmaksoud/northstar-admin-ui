import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { API_CONFIG, loadApiConfig } from './app/core/configuration/api-config';

loadApiConfig()
  .then((config) =>
    bootstrapApplication(AppComponent, {
      providers: [...appConfig.providers, { provide: API_CONFIG, useValue: config }],
    }),
  )
  .catch((error: unknown) => {
    console.error(error);
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent =
      'NorthStar could not start. Check that config.json is available, then reload this page.';
    document.querySelector('app-root')?.replaceChildren(message);
  });
