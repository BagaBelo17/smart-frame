# Rama Foto Inteligentă 🖼️

**Autor:** Atanasiu Stefan, Grupa 331AA  
**Versiune:** 1.0.0  
**Platformă:** Windows (distribuție desktop + server web)

---

## Descriere

Rama Foto Inteligentă este o aplicație de slideshow pentru fotografii, concepută pentru a rula permanent pe un ecran (televizor, monitor, tabletă), simulând o ramă foto digitală. Aplicația poate afișa fotografii din orice folder local, poate reda muzică de fundal și poate sincroniza automat imagini dintr-un dosar public Google Drive — **fără cont Google Cloud și fără autentificare OAuth**.

---

## Funcționalități

### Slideshow
- Afișare automată a fotografiilor din folderul ales
- **Interval configurabil:** 1 – 10 secunde per imagine (implicit 5 s)
- **Tipuri de tranziție:** Fade, Slide Left, Slide Right, Zoom, Blur, Fără tranziție
- **Viteză tranziție:** 0.5 – 3 secunde (implicit 1 s)
- **Mod afișare:** Cover (umple ecranul) sau Contain (imaginea completă)
- **Amestecare aleatorie (Shuffle)** cu algoritm Fisher-Yates
- Detectare automată a fotografiilor noi adăugate în folder (monitorizare în timp real)

### Formate imagine acceptate
`.jpg` `.jpeg` `.png` `.gif` `.bmp` `.webp`

### Muzică de fundal
- Redare automată din folderul `music/`
- Formate acceptate: `.mp3` `.wav` `.ogg` `.m4a` `.flac` `.aac`
- Control volum și mute din interfață sau de la tastatură

### Sincronizare Google Drive
- Descarcă imagini dintr-un **dosar public Google Drive** (partajat cu „Oricine cu linkul")
- Nu necesită cont Google Cloud, credențiale OAuth sau chei API
- Auto-sincronizare la fiecare **10 minute** (opțional)
- Suportă linkuri în toate formatele standard Google Drive:
  - `https://drive.google.com/drive/folders/ID`
  - `https://drive.google.com/drive/u/0/folders/ID`
  - ID-ul dosarului scris direct
- Imaginile descărcate sunt stocate local în cache și slideshow-ul se comută automat pe ele
- ⚠️ **Limitare:** dosarul Drive trebuie să fie partajat public. Dosarele private nu pot fi accesate.

### Interfață
- Ceas și dată afișate pe ecran (format 12h/24h)
- Panoul de setări se ascunde automat după 3 secunde de inactivitate
- Interfața este accesibilă din browser de pe orice dispozitiv din rețeaua locală
- Toate setările sunt salvate local în browser (localStorage) — se păstrează la repornire

---

## Comenzi tastatură

| Tastă | Acțiune |
|-------|---------|
| `Spațiu` | Pauză / Redare |
| `←` | Imaginea anterioară |
| `→` | Imaginea următoare |
| `F` | Fullscreen on/off |
| `M` | Mute / Unmute muzică |
| `S` | Shuffle on/off |
| `Escape` | Ieșire din fullscreen |

---

## Cerințe sistem

| Componentă | Versiune minimă |
|------------|----------------|
| Node.js | 18+ |
| npm | 9+ |
| Windows | 10 / 11 (pentru distribuția desktop) |

---

## Instalare și rulare

### 1. Clonare și instalare dependențe

```bash
git clone https://github.com/BagaBelo17/smart-frame.git
cd smart-frame
npm install
```

### 2. Mod server web (Node.js simplu)

```bash
npm start
```

Deschide `http://localhost:3000` în browser.

Portul poate fi schimbat cu variabila de mediu `PORT`:

```bash
PORT=8080 npm start
```

### 3. Mod dezvoltare (reîncărcare automată)

```bash
npm run dev
```

### 4. Mod aplicație desktop (Electron)

```bash
npm run electron
```

Deschide o fereastră desktop care conține browserul integrat. `F11` comută fullscreen-ul.

---

## Structura proiectului

```
smart-frame/
├── server.js               # Server Express — API REST + servire fișiere
├── electron-main.js        # Procesul principal Electron
├── electron-builder.yml    # Configurare build distribuție
├── package.json
│
├── drive/
│   └── driveSync.js        # Sincronizare Google Drive (scraping public)
│
├── public/                 # Frontend web (servit de Express)
│   ├── index.html
│   ├── css/
│   └── js/
│       ├── app.js          # Orchestrator — inițializare module
│       ├── slideshow.js    # Motor slideshow (tranziții, shuffle, Ken Burns)
│       ├── controls.js     # Taste rapide și controale
│       ├── settings.js     # Panou setări + persistență localStorage
│       ├── drive.js        # UI sincronizare Google Drive
│       └── overlay.js      # Ceas și dată
│
├── photos/                 # Fotografii implicite (slideshow inițial)
├── music/                  # Muzică de fundal
├── drive-cache/            # Cache imagini Google Drive (generat la runtime)
├── build/                  # Resurse build (icon.ico)
├── scripts/                # Scripturi PowerShell pentru build
└── browse-folder.ps1       # Dialog Windows selectare folder
```

---

## Configurare

### Variabile de mediu (`.env`)

Copiază `.env.example` în `.env` și editează după nevoie:

```bash
cp .env.example .env
```

| Variabilă | Implicit | Descriere |
|-----------|---------|-----------|
| `PORT` | `3000` | Portul serverului HTTP |

### Selectare folder fotografii

Din panoul de setări al aplicației:
- **Buton Browse** — deschide dialogul Windows de selectare folder (PowerShell)
- Sau introdu calea manual în câmpul de text

### Google Drive

1. Partajează dosarul Drive ca **„Oricine cu linkul poate vizualiza"**
2. Copiază linkul dosarului
3. Deschide panoul Drive în aplicație, inserează linkul și apasă **Sincronizează**
4. Opțional: activează **Auto-Sync (10 min)** pentru sincronizare periodică automată

---

## Construire distribuție desktop

### Cerințe suplimentare pentru build

```bash
npm install   # asigură că electron-builder este instalat
```

### Build complet (installer NSIS + portabil)

```powershell
.\scripts\build.ps1
```

sau echivalent npm:

```bash
npm run dist:win
```

### Ținte individuale

```powershell
.\scripts\build.ps1 -Target nsis       # Installer Windows (setup.exe)
.\scripts\build.ps1 -Target portable   # Executabil portabil (fără instalare)
```

### Rezultate în `dist/`

| Fișier | Dimensiune | Descriere |
|--------|-----------|-----------|
| `Smart Frame Setup 1.0.0.exe` | ~100 MB | Installer NSIS — instalare per utilizator în `%LocalAppData%\Programs\Smart Frame\`, nu necesită drepturi de administrator |
| `Smart Frame-1.0.0-portable.exe` | ~100 MB | Versiune portabilă — rulează direct, fără instalare |

### Dezinstalare

Din **Panoul de control → Programe** sau direct din `%LocalAppData%\Programs\Smart Frame\Uninstall Smart Frame.exe`.

---

## Arhitectură tehnică

```
┌─────────────────────────────────────────────┐
│               Electron (opțional)           │
│  ┌─────────────────────────────────────┐   │
│  │   BrowserWindow → localhost:PORT   │   │
│  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────┘
              ↕ HTTP (REST API)
┌─────────────────────────────────────────────┐
│         Node.js / Express — server.js       │
│                                             │
│  GET  /api/images              → listă img  │
│  GET  /api/images/:file        → servire    │
│  GET  /api/audio               → listă aud  │
│  GET  /api/audio/:file         → servire    │
│  GET  /api/drive-images/:f/:n  → cache img  │
│  POST /api/settings/folder     → schimb dir │
│  POST /api/browse-folder       → dialog PS1 │
│  GET  /api/drive/status        → stare sync │
│  POST /api/drive/sync          → start sync │
│  GET  /api/drive/sync-status   → progres    │
└─────────────────────────────────────────────┘
              ↕ HTTPS (scraping public)
┌─────────────────────────────────────────────┐
│   Google Drive (embeddedfolderview)         │
│   Foldere publice — fără autentificare      │
└─────────────────────────────────────────────┘
```

**Frontend:** module JavaScript IIFE independente care comunică prin `CustomEvent` pe `document` (`folderChanged`, `slideChanged`, `playStateChanged`, `audioMuteToggled`).

**Monitorizare folder:** chokidar — detectează fișiere noi/șterse în timp real, fără polling.

---

## Securitate

- **Path traversal prevenit** pe toate rutele de servire fișiere — `path.resolve()` + verificare prefix față de directorul de bază
- Sanitizare nume de fișiere descărcate din Google Drive (`path.basename()`)
- Nicio credențială stocată — sincronizarea Drive folosește exclusiv HTTP public
- Variabilele de mediu sunt gestionate prin `.env` (exclus din git)

---

## Depanare

### Aplicația nu pornește pe portul dorit
Portul 3000 poate fi ocupat de alt proces. Schimbă portul:
```bash
PORT=3001 npm start
```

### Dialog Browse nu funcționează
Asigură-te că PowerShell permite execuția scripturilor:
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

### Google Drive nu sincronizează
- Verifică că dosarul Drive este partajat ca **„Oricine cu linkul"** (nu privat)
- Verifică conexiunea la internet
- Dosarele cu mai mult de ~50 de imagini pot dura câteva minute la prima sincronizare

### Avertisment `NODE_OPTIONS` la rularea executabilului din terminal
Mesajul `Most NODE_OPTIONs are not supported in packaged apps` apare dacă variabila de mediu `NODE_OPTIONS` este setată în shell-ul tău de dezvoltare. Nu afectează funcționalitatea. Utilizatorii finali nu vor vedea acest mesaj.

---

## Licență

ISC — Atanasiu Stefan, 331AA
