import { handleStaticApiRequest } from './staticBackend';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isStaticGitHubPagesHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.github.io');
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isStaticGitHubPagesHost()) {
    return handleStaticApiRequest<T>(path, options);
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'StridePulse');

  const apiUrl =
    typeof window !== 'undefined' && path.startsWith('/') && window.location.pathname.endsWith('/')
      ? `.${path}`
      : path;
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      return handleStaticApiRequest<T>(path, options);
    }
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  if ((response.status === 404 || response.status === 405) && !contentType.includes('application/json')) {
    return handleStaticApiRequest<T>(path, options);
  }

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { error: text };
    }
  }

  if (!response.ok) {
    const msg = typeof parsed.error === 'string' ? parsed.error : `Request failed (${response.status})`;
    throw new ApiError(msg, response.status);
  }

  return parsed as T;
}
