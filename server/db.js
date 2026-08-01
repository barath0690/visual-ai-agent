// A tiny JSON-file datastore. Good enough for a demo/interview project —
// swap this module out for Postgres/Mongo in a real deployment without
// touching the rest of the app (see README "Going to production").

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
const RAW_EVENTS_FILE = path.join(DATA_DIR, "raw_events.json");
const ACTIVITIES_FILE = path.join(DATA_DIR, "activity_summaries.json");

function ensureFile(filePath) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, "[]");
  }
}

function init() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  ensureFile(RAW_EVENTS_FILE);
  ensureFile(ACTIVITIES_FILE);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function appendRawEvents(events) {
  const existing = readJson(RAW_EVENTS_FILE);
  const withIds = events.map((e, i) => ({
    id: `${Date.now()}_${i}`,
    ...e
  }));
  writeJson(RAW_EVENTS_FILE, [...existing, ...withIds]);
  return withIds;
}

function appendActivitySummary(summary) {
  const existing = readJson(ACTIVITIES_FILE);
  const record = { id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, ...summary };
  writeJson(ACTIVITIES_FILE, [...existing, record]);
  return record;
}

function getRawEvents({ limit = 100 } = {}) {
  const events = readJson(RAW_EVENTS_FILE);
  return events.slice(-limit).reverse();
}

function getActivitySummaries({ limit = 100 } = {}) {
  const summaries = readJson(ACTIVITIES_FILE);
  return summaries.slice(-limit).reverse();
}

module.exports = {
  init,
  appendRawEvents,
  appendActivitySummary,
  getRawEvents,
  getActivitySummaries
};
