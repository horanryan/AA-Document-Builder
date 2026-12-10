# Absolute Aluminum Document Builder

An offline-first web app for building Absolute Aluminum field documents on an iPad or computer and exporting them as branded PDF packets.

Live at `apps.absolutealuminum.com` (see `CNAME`).

## Document types

| Document | PDF title | Filename label | Notes |
| --- | --- | --- | --- |
| Pre-Construction Checklist | Pre-Construction Checklist | `Precon` | Inspection items with customer-acknowledgment wording, in-house section, summary, photos |
| Quality Control Document | Zero Defect Report | `QC` | Enclosures, Gutters, Pergola & Pan6, Concrete, General, and Inspection Results sections; install crews 2–4 appear only after the previous crew is chosen |
| Material List | Material List | `MaterialList` | Product rows by category, with fuzzy product search and color/size options; no photos or summary |

From a Quality Control draft, **Create Material List** saves the QC draft and opens a new Material List draft that already has the customer, address, and job number filled in.

Switching document tabs carries the shared customer and job fields into a new blank draft of the selected type.

PDFs are named `Customer Name_JobNumber_Label.pdf`, for example `Jane Smith_12345_QC.pdf`.

## Features

- Works offline once it has loaded (service worker app shell)
- Drafts and photos are stored on the device in IndexedDB and never uploaded
- Autosaves about 0.7 seconds after each edit, and again when the app is backgrounded
- Restores the form after iOS Safari returns from previewing a PDF
- Saved-drafts sidebar, with a check mark on drafts that have been downloaded
- Photos with captions, reordering, and removal
- Builds the PDF in the browser with no PDF library; photo pages are added at the end, two per page
- Supports Western European characters (é, ñ, ü, °, ½) in PDF text; other characters print as `?`
- Can be installed to the home screen (web app manifest)

## Signature workflow

The app does not capture signatures. One Click Contractor handles signing:

1. Fill in the document and add photos.
2. Tap **Download PDF Packet**.
3. Upload the PDF to One Click Contractor.
4. One Click Contractor replaces the hidden `{{bsr}}` token with the customer signature and `{{bdr}}` with the signing date.

Material Lists have no signature block.

## Running locally

Service workers need a web server, so don't open `index.html` by double-clicking it. From the repo folder:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

### Testing on an iPad

Serve the folder from a computer on the same Wi-Fi and open the computer's IP address on the iPad, for example `http://192.168.1.50:8080`. To install the app, use Safari's **Share → Add to Home Screen**.

## Deploying changes

The app is static files with no build step. When you change any cached file, bump `CACHE_NAME` in `sw.js` (for example `precon-app-v66` → `v67`) so installed devices replace their cached copy.

The service worker fetches from the network first and falls back to the cache when offline.

## Project structure

```text
├── index.html             App shell markup
├── styles.css             Brand styling and fonts
├── documents.js           Document definitions: fields, checklist items, options, wording, material catalog
├── utils.js               Shared helpers (IDs, downloads, text/byte formatting, escaping)
├── storage.js             IndexedDB access (jobs and photos stores)
├── photos.js              Photo import, resizing, and photo grid
├── pdf.js                 PDF layout and byte-level PDF writer
├── app.js                 Form rendering, events, drafts, autosave
├── sw.js                  Service worker (offline cache)
├── manifest.webmanifest   Install metadata
└── assets/                Logo, icons, fonts
```

The scripts are loaded in order with `defer` and share the global scope, so their order in `index.html` matters.

### Adding or changing a document

Most changes only touch `documents.js`:

- Add or change items in a section list (for example `INSPECTION_ITEMS` or `QC_GUTTER_ITEMS`). Items with `options` render as dropdowns; other items render as text fields, or as a date field when they have `type: 'date'`.
- Customer-facing wording for a selected option goes in that document's `displayedWording`. In the PDF, the wording replaces the raw selection.
- A new document type needs a new entry in `DOCUMENT_TYPES`. A new PDF title also needs its two-line header split in `addHeader` in `pdf.js`.

## Photos

| Stage | Max dimension | JPEG quality |
| --- | --- | --- |
| On import (stored on device) | 1800 px | 78% |
| In the PDF | 1700 px | 74% |

The number of photos is limited only by the device's storage and memory. A packet with many photos can produce a large PDF.

## Production notes

Decisions still open:

1. Whether to keep original photos separately from the compressed PDF copies.
2. Whether the app needs user login and an audit trail. The site is publicly reachable, and all app code, including the names and catalog in `documents.js`, can be viewed by anyone who visits.

If you need hundreds of photos to work reliably on iPad, consider packaging the app with Capacitor and storing photos in the app's file system instead of browser storage.

## Brand colors

The UI and PDFs use the official Absolute Aluminum palette: `#4A3041`, `#0092BC`, `#C4D600`, `#EE2737`, `#E35205`, `#FF7F41`.
