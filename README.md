# Visual AI Activity Agent

A Chrome extension that monitors browser activity and converts it into
meaningful, structured data — not raw event logs. Raw page/screenshot events
are filtered for privacy on-device, batched, sent to a backend, and enriched
into human-readable "activity summaries" (optionally using Claude's vision
API), then stored for analytics.

```
visual-ai-agent/
├── extension/     Chrome extension (Manifest V3)
│   ├── manifest.json
│   ├── background.js   background service worker (queue, batching, screenshots)
│   ├── content.js       content script (page activity detection)
│   ├── popup.html/js    on/off toggle + blocklist UI
│   └── icons/
└── server/        Node/Express backend
    ├── server.js         entrypoint + tiny dashboard
    ├── db.js             JSON-file datastore (swap for Postgres in prod)
    ├── enrich.js          semantic enrichment (Claude vision, or rule-based fallback)
    └── routes/ingest.js  POST /api/events, GET /api/activities
```

## 1. Run the backend

```bash
cd server
npm install
cp .env.example .env      # optional: add ANTHROPIC_API_KEY for real vision enrichment
npm start
```

Server starts at `http://localhost:3000`. Open that URL in a browser to see
the live dashboard of captured activity (auto-refreshes every 5s).

Without an API key, the server still works — it classifies activity by URL
pattern instead of interpreting screenshots. Add `ANTHROPIC_API_KEY` to `.env`
to get real vision-based activity descriptions.

## 2. Load the extension in Chrome

1. Go to `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select the `extension/` folder
5. Click the extension icon in the toolbar to open the popup — monitoring is
   on by default, and you can pause it or edit the blocklist there

Browse normally for a minute, then check the dashboard at
`http://localhost:3000` — you should see activity rows appearing.

## How it works

1. **Content script** watches each page (DOM mutations, visibility, SPA
   navigation) and reports lightweight structural snapshots — never raw form
   values or passwords.
2. **Background service worker** also takes a periodic screenshot of the
   active tab (skipped when the user is idle, or on a blocklisted domain).
3. Everything is queued locally in `chrome.storage.local` and flushed to the
   backend every 30 seconds, with retry via simply leaving unflushed events
   queued if the backend is unreachable.
4. The backend stores the **raw event** (audit trail) and generates a
   **semantic activity summary** — e.g. "Reviewing checkout on Amazon" /
   category `shopping` — either via Claude's vision API or a rule-based
   fallback.
5. Both layers are stored so you can debug from raw data but *query* from
   the semantic layer (e.g. "how much time was spent coding today").

## Privacy design

- Password fields, card fields, and SSN-pattern inputs are detected and their
  page is still logged (for time-tracking) but field values are never read
  or transmitted.
- A configurable domain blocklist (banking, health, etc.) is excluded from
  capture entirely, editable from the extension popup.
- Monitoring can be paused at any time from the popup toggle.
- This is a demo/interview project, not a compliance-ready product — a real
  deployment needs explicit consent flows, data retention limits, and a
  deletion API to meet GDPR/CCPA requirements.

## Going to production

- Swap `db.js` (JSON file) for Postgres — the raw_events / activity_summaries
  shape maps directly to two tables.
- Store screenshots in blob storage (S3), not inline in the DB.
- Sample/dedupe screenshots with perceptual hashing before sending to the
  vision model — enriching every frame doesn't scale cost-wise.
- Add auth (API key or JWT) on the ingestion endpoint.
- Move the local queue from `chrome.storage.local` to IndexedDB for larger
  buffer capacity and transactional writes.
