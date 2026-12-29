# MOMENTS — A Journal of My Life

A Firebase-powered personal journal built with HTML, CSS, and Vanilla JavaScript.

## Run locally

Serve the folder over HTTP because the app uses JavaScript modules and IndexedDB; do not open `index.html` directly.

- VS Code: use an HTTP development server such as Live Server.
- Python: run `python -m http.server 8000` from this folder and visit `http://localhost:8000`.

## Firebase setup

The app initializes the official Firebase modular SDK with the MOMENTS Firebase configuration.

1. Enable Email/Password in Firebase Authentication.
2. Create a Realtime Database.
3. Deploy `database.rules.json` as the Realtime Database rules.
4. Serve or deploy the static site over HTTPS.

Each account owns data only under its Firebase UID. Existing IndexedDB data is migrated after the first successful login and is kept locally until cloud migration is confirmed.

Administrator privileges must be assigned by Firebase Admin SDK custom claims. The frontend does not grant admin access.

## Deploy to GitHub Pages

1. Push the project files to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Select **Deploy from a branch**, choose the branch and `/ (root)` folder, then save.
4. Open the published URL over HTTPS.

This is A static site backed by Firebase Authentication and Realtime Database. The browser keeps a local cache for migration and network recovery.

## Features

- Daily journal entries with rich-text formatting, autosave drafts, publish/edit/delete, mood, category, tags, favorites, and guided reflections.
- Monthly calendar navigation with entry counts, mood markers, year/month controls, and quick entry creation.
- Archive search with keyword highlighting, date range, month/year, category, mood, tag, and favorite filters.
- Photo uploads with thumbnails, entry insertion, albums, captions/descriptions, gallery, and lightbox.
- Life timeline milestones, On This Day memories, goals with progress, and scheduled future letters.
- Monthly mood summaries, annual mood trends and recaps, writing streaks, activity, favorite entries, and frequent tags.
- Individual, selected-entry, month, or year print/export through the browser's **Save as PDF** dialog.
- JSON backup and restore, including photo blobs, thumbnails, albums, milestones, and preferences.
- Vietnamese-first and English interface with persistent language selection; Rose Pink, Ocean Blue, and Dark Mode themes; adjustable reading size; writing reminders while the site is open; keyboard save shortcut; and distraction-free mode.
- Grouped, fixed-width desktop navigation with a touch-friendly mobile drawer and localized labels.

## Storage, backup, and privacy

Journal content, goals, letters, albums, milestones, and photo data are stored in IndexedDB. Lightweight language, appearance, and writing preferences use LocalStorage. Data does not automatically sync between devices and is not encrypted; anyone with access to the same browser profile may be able to access it. Future-letter locking is date-based UI behavior, not encryption.

Use **Settings → Export full backup** to download a JSON archive. Restoring a backup replaces the current local journal only after confirmation. Backups include images and can be large; store them somewhere private and safe. PDF export opens a browser print dialog; choose **Save as PDF** to create a PDF file.
