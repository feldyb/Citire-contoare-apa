# Consum Apă – design (scurt)

## Scop
Bogdan citește lunar 2 contoare de apă rece (Bucătărie, Baie) pentru ap. 17, bl. 77, Aleea Mimozei 12.
Vrea o aplicație pe telefon care: ține indexurile, calculează consumul, arată evoluția și salvează
automat pe Google Drive într-un folder creat de aplicație.

## Obiective
- Introducere lunară rapidă: indexul vechi se completează din luna anterioară; volumul și totalul se calculează singure.
- Avertizări: index nou < index vechi; consum > 2× media ultimelor luni.
- Istoric (tabel) + grafic consum lunar pe contor.
- Salvare automată pe Drive, folder „Consum Apă – ap. 17”: `consum-apa.json` (date) + `consum-apa.csv` (Excel).
- Offline: salvează local, sincronizează pe Drive când revine conexiunea.
- Buton „Fișă A6”: fișa lunii completată, de tipărit (A6 orizontal).

## Non-obiective
- Fără facturare/prețuri, fără mai multe apartamente, fără apă caldă/gaz/curent în prima versiune.

## Anti-obiective
- Să piardă date (local e sursa de adevăr; Drive e copia).
- Acces la tot Drive-ul (doar scope `drive.file`).

## Abordări
1. **PWA vanilla JS pe GitHub Pages + Google Drive API (OAuth Google Identity Services, scope drive.file)** – ales: stack-ul lui obișnuit, instalabil, offline.
2. Artifact în Claude cu conectorul Drive – nu funcționează offline, nu e aplicație pe telefon.
3. Android nativ – prea mult pentru nevoia asta.

## Decizii (ale mele, de corectat)
- Contoare fixe: Bucătărie, Baie (ca pe fișă); structura datelor permite adăugarea altora.
- Fișiere: `index.html` (tot codul), `manifest.json`, `sw.js`, `icon.svg`. Fără build, fără librării externe (grafic în SVG propriu).
- CLIENT_ID Google se pune într-o constantă la începutul fișierului + ghid de configurare (README).
- Sincronizare: la fiecare salvare + la pornire; conflict rezolvat prin unire pe lună (ultima modificare câștigă, câmp `updatedAt`).
