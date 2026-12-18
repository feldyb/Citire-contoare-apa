# Consum Apă Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA pentru citirea lunară a 2 contoare de apă rece, cu istoric, grafic, fișă A6 și salvare automată pe Google Drive.

**Architecture:** Logica pură în `logic.js` (module ES, testat cu `node --test`), sincronizarea Drive în `drive.js` (Google Identity Services + Drive REST v3), UI în `index.html` + `app.js`. Datele stau în localStorage (sursă de adevăr) și se copiază pe Drive.

**Tech Stack:** Vanilla JS (ES modules), SVG propriu pentru grafic, Service Worker, Google Identity Services token client, Drive API v3. Fără build, fără npm la runtime.

**Spec:** `docs/2026-12-18-consum-apa-design.md`

## Global Constraints
- Contoare: `bucatarie` („Bucătărie”), `baie` („Baie”).
- Folder Drive: „Consum Apă – ap. 17”; fișiere `consum-apa.json`, `consum-apa.csv`.
- Scope OAuth: `https://www.googleapis.com/auth/drive.file` exclusiv.
- Antet fișă: Feldiorean Gelu Bogdan, nr. persoane 4, str. Aleea Mimozei nr. 12, bl. 77, sc. A, ap. 17.
- Fișă A6 orizontal 148 × 105 mm.
- Text UI în română.

## Review Focus
1. Primul lansament fără date: indexul vechi e gol și editabil, nu 0 forțat.
2. Index nou < vechi (contor schimbat): avertizare, dar salvarea permisă.
3. Fără internet / fără CLIENT_ID: aplicația funcționează complet local, status „nesincronizat”.
4. Lună editată de două ori sau pe 2 telefoane: unire pe lună, ultimul `updatedAt` câștigă.
5. Valori zecimale (ex. 947,5 cu virgulă): acceptate.

---

### Task 1: Logica de date

**Files:** Create `logic.js`, `tests/logic.test.mjs`

**Interfaces – Produces:**
- `parseNum(s: string) -> number|null` (acceptă virgulă)
- `prevReading(data, month: 'YYYY-MM', meter) -> number|null` – indexul nou din cea mai recentă lună anterioară
- `volume(oldIdx, newIdx) -> number|null` (rotunjit la 0.01)
- `warnings(data, month) -> string[]` – „index nou mai mic decât cel vechi”, „consum peste dublul mediei”
- `merge(local, remote) -> data` (pe lună, `updatedAt` maxim)
- `toCSV(data) -> string` (`Luna;Contor;Index vechi;Index nou;Volum`, separator `;`)
- Model: `{ version:1, months: { 'YYYY-MM': { updatedAt:number, readings:{ bucatarie:{old,new}, baie:{old,new} } } } }`

- [ ] Test: `prevReading` pe 2026-04 cu 2026-03 {bucatarie new 950} → 950; fără lună anterioară → null
- [ ] Test: `volume(947,950)`=3; `volume(1015,1019)`=4; `parseNum('947,5')`=947.5
- [ ] Test: `warnings` cu new<old conține „mai mic”; cu 3 luni de 3 mc și luna curentă 10 conține „dublul”
- [ ] Test: `merge` păstrează luna cu `updatedAt` mai mare și luni care există doar într-o parte
- [ ] Run `node --test tests/` → FAIL, implementează, → PASS

### Task 2: Sincronizare Drive

**Files:** Create `drive.js`

**Interfaces – Produces:** `initDrive(clientId) `, `signIn() -> Promise`, `isSignedIn() -> bool`, `syncToDrive(data) -> Promise<data>` (asigură folderul, descarcă JSON remote, `merge`, urcă JSON+CSV), `ensureFolder() -> folderId`.
- Caută folderul cu `q: name='Consum Apă – ap. 17' and mimeType='application/vnd.google-apps.folder' and trashed=false`; creează dacă lipsește. Id-urile se țin în localStorage.
- Upload multipart (`uploadType=multipart`), PATCH dacă fișierul există.
- [ ] Verificare: `node --check drive.js`; test manual după configurarea CLIENT_ID.

### Task 3: UI + fișă A6 + PWA

**Files:** Create `index.html`, `app.js`, `manifest.json`, `sw.js`, `icon.svg`, `README.md`

- Tab-uri: Citire (lună, pentru fiecare contor: vechi precompletat, nou, volum live; total; avertizări; Salvează), Istoric (tabel + grafic bare SVG pe contor, ultimele 12 luni), Setări (Conectare Google, status sincronizare, export/import JSON).
- Salvare → localStorage → `syncToDrive` dacă e conectat și online; la `online` și la pornire se reîncearcă.
- Fișă A6: fereastră de tipărire cu `@page { size: 148mm 105mm }`, aceeași machetă ca fișa Word, completată pentru luna aleasă.
- SW: cache-first pentru fișierele aplicației; nu cache-uiește apelurile Google.
- README: pașii Google Cloud (proiect, Drive API, ecran consimțământ, OAuth client Web cu origin `https://feldyb.github.io`), unde se pune CLIENT_ID, publicare pe GitHub Pages.
- [ ] Verificare: deschis în Chromium headless, screenshot pentru Citire/Istoric/Fișă; date de test martie 2026 (947→950, 1015→1019) dau total 7.
