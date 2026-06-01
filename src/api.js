// Thin client over the Netlify Function that persists to Netlify Database.
const ENDPOINT = "/api/stakeholders";

async function handle(res) {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try { message = (await res.json()).error || message; } catch { /* no body */ }
    throw new Error(message);
  }
  return res.status === 204 ? null : res.json();
}

export function listStakeholders() {
  return fetch(ENDPOINT).then(handle);
}

export function createStakeholder(node) {
  return fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(node),
  }).then(handle);
}

export function updateStakeholder(node) {
  return fetch(ENDPOINT, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(node),
  }).then(handle);
}

export function deleteStakeholder(id) {
  return fetch(`${ENDPOINT}?id=${id}`, { method: "DELETE" }).then(handle);
}
