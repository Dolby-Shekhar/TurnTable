import { API_URL } from '../config.js';

// Random per-browser secret: the server scopes saved settings to it.
function loadOwnerToken() {
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const stored = localStorage.getItem('viewer-owner');
    if (stored) return stored;
    localStorage.setItem('viewer-owner', fresh);
  } catch {
    /* storage blocked: the token lasts for this tab only */
  }
  return fresh;
}
const ownerToken = loadOwnerToken();

async function request(path, { timeout = 70_000, headers, ...options } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { ...headers, 'X-Owner-Token': ownerToken },
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new Error('Cannot reach the server. Is the API running?');
  }
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = body?.error?.details ? ` (${Object.keys(body.error.details).join(', ')})` : '';
    throw new Error((body?.error?.message || `Request failed (${res.status})`) + details);
  }
  if (!body?.data) throw new Error('Unexpected response from the server');
  return body;
}

export async function uploadModel(file) {
  const form = new FormData();
  form.append('model', file);
  return (await request('/api/models/upload', { method: 'POST', body: form, timeout: 300_000 })).data;
}

export async function saveSettings(payload) {
  return (
    await request('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  ).data;
}

export async function fetchSettings(limit = 20) {
  return (await request(`/api/settings?limit=${limit}`)).data;
}

export async function deleteSettings(id) {
  await request(`/api/settings/${id}`, { method: 'DELETE' });
}
