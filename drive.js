// Sincronizare Google Drive (Google Identity Services + Drive API v3, scope drive.file)
import { merge, toCSV } from './logic.js';

export const FOLDER_NAME = 'Consum Apă – ap. 17';
const JSON_NAME = 'consum-apa.json';
const CSV_NAME = 'consum-apa.csv';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const LS = 'consumApa.drive';

let tokenClient = null;
let state = load();

function load() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } }
function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} }

export function isConfigured(clientId) { return !!clientId && !clientId.startsWith('PUNE_AICI'); }
export function wasConnected() { return !!state.connected; }
export function isSignedIn() { return !!state.token && Date.now() < (state.exp || 0) - 60000; }

function loadGIS() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = res; s.onerror = () => rej(new Error('Nu pot încărca Google (fără internet?)'));
    document.head.appendChild(s);
  });
}

export async function initDrive(clientId) {
  if (!isConfigured(clientId)) return false;
  await loadGIS();
  tokenClient = google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: SCOPE, callback: () => {} });
  return true;
}

// Trebuie apelată dintr-un click (altfel browserul blochează fereastra Google)
export function signIn(silent = false) {
  return new Promise((resolve, reject) => {
    if (!tokenClient) return reject(new Error('Google nu e configurat'));
    tokenClient.callback = (r) => {
      if (r.error) return reject(new Error(r.error));
      state.token = r.access_token;
      state.exp = Date.now() + (r.expires_in || 3600) * 1000;
      state.connected = true;
      save();
      resolve();
    };
    tokenClient.error_callback = (e) => reject(new Error(e?.type || 'autentificare eșuată'));
    tokenClient.requestAccessToken({ prompt: silent ? '' : 'consent' });
  });
}

export function signOut() {
  if (state.token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(state.token, () => {});
  state = {}; save();
}

async function api(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${state.token}`, ...(opts.headers || {}) } });
  if (r.status === 401) { state.token = null; save(); throw new Error('Sesiunea Google a expirat – reconectează-te'); }
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function findFile(name, parent, mime) {
  let query = `name='${q(name)}' and trashed=false`;
  if (parent) query += ` and '${parent}' in parents`;
  if (mime) query += ` and mimeType='${mime}'`;
  const r = await api(`${API}/files?q=${encodeURIComponent(query)}&fields=files(id)&spaces=drive`);
  return (await r.json()).files?.[0]?.id || null;
}

async function exists(id) {
  if (!id) return false;
  try {
    const r = await api(`${API}/files/${id}?fields=id,trashed`);
    return !(await r.json()).trashed;
  } catch { return false; }
}

export async function ensureFolder() {
  if (await exists(state.folderId)) return state.folderId;
  const FOLDER = 'application/vnd.google-apps.folder';
  let id = await findFile(FOLDER_NAME, null, FOLDER);
  if (!id) {
    const r = await api(`${API}/files?fields=id`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER }),
    });
    id = (await r.json()).id;
  }
  state.folderId = id; state.files = {}; save();
  return id;
}

async function upload(name, content, mime, folderId) {
  state.files = state.files || {};
  let id = state.files[name];
  if (!(await exists(id))) id = await findFile(name, folderId);
  const meta = id ? { name } : { name, parents: [folderId] };
  const boundary = 'b' + Math.random().toString(36).slice(2);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: ${mime}\r\n\r\n${content}\r\n--${boundary}--`;
  const url = id ? `${UPLOAD}/files/${id}?uploadType=multipart&fields=id` : `${UPLOAD}/files?uploadType=multipart&fields=id`;
  const r = await api(url, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  state.files[name] = (await r.json()).id; save();
}

async function download(name, folderId) {
  state.files = state.files || {};
  let id = state.files[name];
  if (!(await exists(id))) id = await findFile(name, folderId);
  if (!id) return null;
  state.files[name] = id; save();
  const r = await api(`${API}/files/${id}?alt=media`);
  try { return JSON.parse(await r.text()); } catch { return null; }
}

// Unește datele locale cu cele de pe Drive, urcă rezultatul. Întoarce datele unite.
export async function syncToDrive(data) {
  if (!isSignedIn()) throw new Error('Neconectat la Google');
  const folderId = await ensureFolder();
  const merged = merge(data, await download(JSON_NAME, folderId));
  await upload(JSON_NAME, JSON.stringify(merged, null, 1), 'application/json', folderId);
  await upload(CSV_NAME, '\uFEFF' + toCSV(merged), 'text/csv', folderId);
  state.lastSync = Date.now(); save();
  return merged;
}

export const lastSync = () => state.lastSync || null;
