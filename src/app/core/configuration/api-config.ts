import { InjectionToken } from '@angular/core';

export interface ApiConfig {
  apiBaseUrl: string;
  baseUrl: string;
  healthUrl: string;
}

// Override at deployment using public/config.json; secrets never belong in this file.
export const API_CONFIG = new InjectionToken<ApiConfig>('API_CONFIG', {
  providedIn: 'root',
  factory: () => ({ apiBaseUrl: '/api', baseUrl: '/api/catalog', healthUrl: '/health' }),
});

export async function loadApiConfig(): Promise<ApiConfig> {
  const response = await fetch('config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Application configuration could not be loaded.');
  const value: unknown = await response.json();
  if (
    typeof value !== 'object' ||
    value === null ||
    !('baseUrl' in value) ||
    !('healthUrl' in value) ||
    typeof value.baseUrl !== 'string' ||
    typeof value.healthUrl !== 'string'
  ) {
    throw new Error('Application configuration is invalid.');
  }
  const rawApiBase =
    'apiBaseUrl' in value && typeof value.apiBaseUrl === 'string'
      ? value.apiBaseUrl
      : value.baseUrl.replace(/\/catalog\/?$/i, '') || '/api';

  for (const url of [rawApiBase, value.baseUrl, value.healthUrl]) {
    if (!(url.startsWith('/') && !url.startsWith('//')) && !/^https:\/\//i.test(url)) {
      throw new Error('API URLs must be same-origin paths or HTTPS URLs.');
    }
  }
  return {
    apiBaseUrl: rawApiBase.replace(/\/$/, ''),
    baseUrl: value.baseUrl.replace(/\/$/, ''),
    healthUrl: value.healthUrl.replace(/\/$/, ''),
  };
}
