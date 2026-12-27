import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

if (location.origin === 'http://127.0.0.1:4287' && location.hash.startsWith('#session=')) {
  sessionStorage.setItem('budgetSession', location.hash.slice(9));
  history.replaceState(null, '', '/');
}
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
