/**
 * Environment variable validation utility for frontend
 * Validates optional Vite environment variables
 */

interface EnvConfig {
  VITE_API_BASE_URL: string;
}

const DEFAULT_API_BASE_URL = '/api';

function isValidApiBaseUrl(value: string): boolean {
  if (value.startsWith('/')) {
    return value.length > 1;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates and parses environment variables
 * @throws Error if explicitly provided variables are invalid
 * @returns Validated environment configuration
 */
export function validateEnv(): EnvConfig {
  const errors: string[] = [];

  const apiBaseUrl = getEnvConfig().VITE_API_BASE_URL;
  if (!isValidApiBaseUrl(apiBaseUrl)) {
    errors.push(
      `VITE_API_BASE_URL must be a valid http(s) URL or relative path starting with '/'. Got: ${apiBaseUrl}`
    );
  }

  if (errors.length > 0) {
    throw new Error(
      `Environment variable validation failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`
    );
  }

  return {
    VITE_API_BASE_URL: apiBaseUrl,
  };
}

/**
 * Gets validated environment configuration
 * Should be called after validateEnv() has been run
 */
export function getEnvConfig(): EnvConfig {
  const raw = import.meta.env.VITE_API_BASE_URL;
  return {
    VITE_API_BASE_URL:
      typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : DEFAULT_API_BASE_URL,
  };
}
