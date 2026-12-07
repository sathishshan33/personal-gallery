# Personal Gallery

A private, Google Drive-backed multimedia gallery with a dark desktop-inspired interface. Upload, stream, organize, and preview photos, videos, audio, and documents directly from your Google Drive `personal-gallery/` folder.

## Features

- **Google Drive Storage**: All original media files are stored in and streamed directly from your Google Drive `personal-gallery/` folder. No separate local media server is required.
- **All Media Types**:
  - **Photos**: JPG, JPEG, PNG, WebP, GIF, SVG (sandboxed), AVIF, HEIC/HEIF
  - **Videos**: MP4, M4V, WebM, MOV, MKV, AVI, OGV
  - **Audio**: MP3, WAV, FLAC, AAC, M4A, OGG, OPUS
  - **Documents**: PDF (inline viewer), TXT, MD, CSV, JSON (inline reader), Office docs, and archives
- **Full-Screen Media Viewer**:
  - **Images**: Zoom, pan/drag, fit-to-screen vs. 1:1 original size, 90° rotation, keyboard/swipe navigation, and metadata panel.
  - **Video Player**: Custom player with HTTP Range seeking directly from Google Drive, playback speed (`0.5x`–`2x`), volume/mute, Picture-in-Picture, fullscreen, keyboard shortcuts, and playback resume.
  - **Audio Player**: Queue playlist, seek bar, volume, and playback speed controls.
- **Organization & Search**:
  - Instant search (`Ctrl/Cmd + K`) with suggestions across filenames, formats, dates, and albums.
  - Albums (create, rename, delete, set cover, add/remove items without duplicating files).
  - Favorites, Recently Added, multi-select bulk actions (favorite, add to album, ZIP download, trash delete), and virtualized Grid/List views.
- **Drag-and-Drop Multi-File Upload**: Individual and overall progress bars, file format/size validation, duplicate name detection, cancel, and retry.
- **Google Drive Storage Dashboard**: Live Drive quota usage, available capacity, and media distribution by category.
- **Security**: Google OAuth 2.0 with `HttpOnly` HMAC-signed session cookies, optional `ALLOWED_EMAILS` allowlist, CSRF origin guard, Helmet CSP, rate limiting, and `X-Robots-Tag: noindex`.

## Architecture

```
personal-gallery/
├── apps/
│   ├── server/          # Express + TypeScript API (Google OAuth, Drive proxy/streaming, albums & prefs)
│   └── web/             # React 19 + Vite + Tailwind CSS + TanStack Query + Radix UI + TanStack Virtual
├── .env.example         # Environment variable template
└── package.json         # npm workspaces root scripts
```

- **Media & App Metadata**: Stored directly in your Google Drive `personal-gallery/` folder (`gallery-data.json` holds favorites, albums, recently viewed history, and preferences so your organization data stays with your Drive).

## Prerequisites

- **Node.js** 20+ and **npm**
- A **Google Cloud Project** with:
  1. **Google Drive API** enabled
  2. **OAuth 2.0 Client ID** (Web application)
  3. Authorized JavaScript origin: `http://localhost:4000`
  4. Authorized redirect URI: `http://localhost:4000/api/auth/google/callback`

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and fill in your credentials:
   ```env
   NODE_ENV=development
   PORT=4000
   CLIENT_URL=http://localhost:4000/web
   SERVER_URL=http://localhost:4000/api

   # Generate a strong random string (at least 32 characters)
   SESSION_SECRET=replace_with_a_long_random_secret_at_least_32_chars

   # Optional: comma-separated list of allowed Google emails (leave empty to allow any verified Google account)
   ALLOWED_EMAILS=

   # Google OAuth 2.0 Credentials
   GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   GOOGLE_REDIRECT_URI=http://localhost:4000/api/auth/google/callback

   # Maximum upload size per file (MB)
   MAX_UPLOAD_MB=500
   ```

3. **Start the application** (API at `/api`, frontend at `/web` on port `4000`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:4000/web` in your browser.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run both API server and Vite dev server concurrently |
| `npm run dev:server` | Run the Express API server in watch mode |
| `npm run dev:web` | Run the Vite frontend dev server |
| `npm run typecheck` | Type-check both `apps/server` and `apps/web` |
| `npm run build` | Build production bundles for server and web |

## API Overview

| Endpoint | Description |
| --- | --- |
| `GET /api/auth/google` | Start Google OAuth 2.0 flow |
| `GET /api/auth/me` | Check current authenticated session |
| `POST /api/auth/logout` | Clear session cookie |
| `GET /api/media` | List all media in Google Drive `personal-gallery/` |
| `GET /api/media/storage` | Get Google Drive storage quota |
| `POST /api/media/upload` | Upload a file to Google Drive `personal-gallery/` |
| `GET /api/media/stream/:id` | Stream or download media from Google Drive (supports HTTP Range) |
| `GET /api/media/thumbnail/:id` | Proxy media thumbnail from Google Drive |
| `DELETE /api/media/:id` | Move a file to Google Drive trash |
| `POST /api/media/bulk-delete` | Move multiple files to Google Drive trash |
| `POST /api/media/bulk-download` | Download multiple files as a `.zip` archive |
| `POST /api/media/favorite` | Toggle favorite status |
| `GET/POST/PATCH/DELETE /api/albums` | Manage albums and album items |
| `GET/PATCH /api/preferences` | Read and update UI/playback preferences |
