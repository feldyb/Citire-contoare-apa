# Consum Apă – ap. 17

Aplicație (PWA) pentru citirea lunară a contoarelor de apă rece (Bucătărie, Baie),
cu istoric, grafic, fișă A6 de tipărit și salvare automată pe Google Drive.

Datele stau întâi pe telefon; când ești conectat și ai internet, se copiază pe Drive în folderul
**„Consum Apă – ap. 17”** (creat automat): `consum-apa.json` (datele) și `consum-apa.csv` (se deschide în Excel).

## 1. Publicare pe GitHub Pages
1. Repo: `feldyb/Citire-contoare-apa`.
2. Urcă toate fișierele din acest folder (fără `docs/` și `tests/` dacă vrei).
3. Settings → Pages → Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
4. Aplicația va fi la `https://feldyb.github.io/Citire-contoare-apa/`.

## 2. Client ID Google (o singură dată, ~10 minute)
1. Intră pe https://console.cloud.google.com/ → creează un proiect nou, de ex. „Consum Apa”.
2. **APIs & Services → Library** → caută **Google Drive API** → **Enable**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type: **External**, nume aplicație „Consum Apă”, emailul tău.
   - La **Audience / Test users** adaugă `feldyb02@gmail.com`.
   - Scope: `.../auth/drive.file` (doar fișierele create de aplicație).
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**: `https://feldyb.github.io`
   - (pentru test local poți adăuga și `http://localhost:8000`)
5. Copiază **Client ID**-ul (se termină în `.apps.googleusercontent.com`).
6. În `app.js`, înlocuiește:
   ```js
   const GOOGLE_CLIENT_ID = 'PUNE_AICI_CLIENT_ID.apps.googleusercontent.com';
   ```
   cu Client ID-ul tău, apoi urcă din nou `app.js` pe GitHub.

> Aplicația rămâne în modul „Testing” – e suficient, tu fiind utilizator de test.
> Google îți va arăta „Google hasn’t verified this app” → **Continue**: e aplicația ta.

## 3. Pe telefon
1. Deschide `https://feldyb.github.io/Citire-contoare-apa/` în Chrome → meniul ⋮ → **Adaugă pe ecranul de pornire / Instalează**.
2. **Setări → Conectează Google Drive** → alege contul și permite accesul.
3. **Citire** → treci indexurile noi → **Salvează**. Gata: e pe telefon și pe Drive.

## Notițe
- Indexul vechi se completează singur din luna anterioară (se poate corecta).
- Avertizează dacă indexul nou e mai mic decât cel vechi sau consumul e peste dublul mediei.
- Fără internet se salvează local; la revenirea conexiunii (sau la următoarea salvare) se trimite pe Drive.
- Autorizarea Google durează ~1 oră; după aceea, la prima salvare apare scurt fereastra Google.
- Pe două telefoane: datele se unesc pe lună (ultima modificare câștigă).
- **Setări → Export JSON** = copie de siguranță manuală.
