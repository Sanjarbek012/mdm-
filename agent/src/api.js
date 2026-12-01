'use strict';

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function createApi(serverUrl) {
  const base = serverUrl.replace(/\/+$/, '');

  async function post(path, body, token) {
    const res = await fetch(base + '/api' + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
      throw new ApiError(msg || `HTTP ${res.status}`, res.status);
    }
    return data;
  }

  return {
    register: (body) => post('/agent/register', body),
    heartbeat: (token, body) => post('/agent/heartbeat', body, token),
  };
}

module.exports = { createApi, ApiError };
