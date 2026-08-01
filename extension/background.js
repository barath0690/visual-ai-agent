// ===== Visual AI Agent — Background Service Worker =====
// Responsibilities:
//   1. Receive activity events from content scripts
//   2. Periodically capture a screenshot of the active tab
//   3. Buffer everything locally (chrome.storage.local acts as our queue)
//   4. Batch-flush the queue to the backend on a timer
//   5. Respect the monitoring on/off toggle and the domain blocklist

const API_URL = "http://localhost:3000/api/events";
const FLUSH_ALARM = "visualAgentFlush";
const SCREENSHOT_ALARM = "visualAgentScreenshot";
const FLUSH_INTERVAL_MINUTES = 0.5; // flush every 30s
const SCREENSHOT_INTERVAL_MINUTES = 0.5; // screenshot every 30s
const MAX_QUEUE_SIZE = 200; // drop oldest events past this to bound memory

const DEFAULT_BLOCKLIST = [
  "chase.com",
  "bankofamerica.com",
  "paypal.com",
  "*.health",
  "healthcare.gov"
];

// ---- Setup ----
chrome.runtime.onInstalled.addListener(async () => {
  const { monitoringEnabled, blocklist } = await chrome.storage.local.get([
    "monitoringEnabled",
    "blocklist"
  ]);
  if (monitoringEnabled === undefined) {
    await chrome.storage.local.set({ monitoringEnabled: true });
  }
  if (!blocklist) {
    await chrome.storage.local.set({ blocklist: DEFAULT_BLOCKLIST });
  }
  chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: FLUSH_INTERVAL_MINUTES });
  chrome.alarms.create(SCREENSHOT_ALARM, { periodInMinutes: SCREENSHOT_INTERVAL_MINUTES });
});

// ---- Message handler: content script -> background ----
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "ACTIVITY_EVENT") {
    handleIncomingEvent(message.payload, sender);
  }
  return false;
});

async function isMonitoringEnabled() {
  const { monitoringEnabled } = await chrome.storage.local.get("monitoringEnabled");
  return monitoringEnabled !== false;
}

function isBlockedDomain(url, blocklist) {
  try {
    const host = new URL(url).hostname;
    return blocklist.some((entry) => {
      const pattern = entry.replace("*.", "");
      return host.includes(pattern);
    });
  } catch {
    return false;
  }
}

async function handleIncomingEvent(payload, sender) {
  if (!(await isMonitoringEnabled())) return;

  const { blocklist = DEFAULT_BLOCKLIST } = await chrome.storage.local.get("blocklist");
  if (isBlockedDomain(payload.url, blocklist)) return; // never queue blocked domains

  const event = {
    ...payload,
    tabId: sender.tab ? sender.tab.id : null,
    ts: Date.now()
  };

  await pushToQueue(event);
}

// ---- Local queue (bounded) ----
async function pushToQueue(event) {
  const { eventQueue = [] } = await chrome.storage.local.get("eventQueue");
  eventQueue.push(event);
  // Bound the queue: drop oldest first if we're offline for a long time
  const trimmed = eventQueue.length > MAX_QUEUE_SIZE
    ? eventQueue.slice(eventQueue.length - MAX_QUEUE_SIZE)
    : eventQueue;
  await chrome.storage.local.set({ eventQueue: trimmed });
}

// ---- Periodic screenshot capture (active tab only) ----
async function captureActiveTabScreenshot() {
  if (!(await isMonitoringEnabled())) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.startsWith("http")) return;

  const { blocklist = DEFAULT_BLOCKLIST } = await chrome.storage.local.get("blocklist");
  if (isBlockedDomain(tab.url, blocklist)) return;

  // Skip capture if the user has been idle — no point logging an empty screen
  const idleState = await chrome.idle.queryState(60);
  if (idleState !== "active") return;

  try {
    const dataUrl = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 40 });
    await pushToQueue({
      type: "screenshot",
      url: tab.url,
      title: tab.title,
      screenshot: dataUrl, // base64 jpeg; redacted further server-side if needed
      ts: Date.now()
    });
  } catch (err) {
    // captureVisibleTab throws on chrome:// pages, devtools, etc — safe to ignore
  }
}

// ---- Flush queue to backend ----
async function flushQueue() {
  const { eventQueue = [] } = await chrome.storage.local.get("eventQueue");
  if (eventQueue.length === 0) return;

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: eventQueue })
    });
    if (res.ok) {
      await chrome.storage.local.set({ eventQueue: [] });
    }
    // if it fails, we simply leave the queue in place and retry on next alarm
  } catch (err) {
    // backend unreachable — events stay queued, bounded by MAX_QUEUE_SIZE
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === FLUSH_ALARM) flushQueue();
  if (alarm.name === SCREENSHOT_ALARM) captureActiveTabScreenshot();
});
