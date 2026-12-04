/**
 * public/js/api.js
 * ----------------
 * Shared fetch wrapper for all frontend pages.
 * Automatically sends session cookies (same-origin) and attaches the
 * X-CSRF-Token header on state-changing HTTP methods.
 */

const ApiClient = (() => {
  let csrfToken = '';

  async function ensureCsrfToken() {
    if (csrfToken) {
      return csrfToken;
    }
    const res = await fetch('/api/auth/csrf', {
      method: 'GET',
      credentials: 'same-origin',
    });
    const data = await res.json();
    if (data && data.csrfToken) {
      csrfToken = data.csrfToken;
    }
    return csrfToken;
  }

  function setCsrfToken(token) {
    if (typeof token === 'string' && token.length > 0) {
      csrfToken = token;
    }
  }

  async function request(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const isSafe = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const headers = { ...(options.headers || {}) };

    if (!isSafe) {
      const token = await ensureCsrfToken();
      if (token) {
        headers['X-CSRF-Token'] = token;
      }
    }

    let body = options.body;
    if (body && !(body instanceof FormData) && typeof body === 'object') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const res = await fetch(url, {
      method,
      headers,
      body,
      credentials: 'same-origin',
    });

    let payload = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await res.json();
    } else {
      const text = await res.text();
      payload = text ? { message: text } : null;
    }

    if (payload && payload.csrfToken) {
      setCsrfToken(payload.csrfToken);
    }

    if (!res.ok) {
      const err = new Error(
        (payload && (payload.error || payload.message)) ||
          `Request failed with status ${res.status}`
      );
      err.status = res.status;
      err.payload = payload;
      throw err;
    }

    return payload;
  }

  return {
    ensureCsrfToken,
    setCsrfToken,
    request,
  };
})();

window.ApiClient = ApiClient;
