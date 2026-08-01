// ===== Visual AI Agent — Content Script =====
// Runs on every page. Watches for meaningful activity and reports it to the
// background service worker. Never sends raw form values, passwords, or
// anything from fields flagged as sensitive.

const SENSITIVE_SELECTORS = [
  'input[type="password"]',
  'input[autocomplete*="cc-"]',
  'input[name*="card"]',
  'input[name*="ssn"]',
  'input[name*="password"]'
];

let lastSentAt = 0;
const DEBOUNCE_MS = 1000;

function isSensitivePage() {
  return SENSITIVE_SELECTORS.some((sel) => document.querySelector(sel));
}

function buildSnapshot() {
  return {
    type: "page_activity",
    url: location.href,
    title: document.title,
    // A light structural summary only — no field values, no user-entered text
    headingsCount: document.querySelectorAll("h1,h2,h3").length,
    formsPresent: document.forms.length > 0,
    containsSensitiveFields: isSensitivePage(),
    visibilityState: document.visibilityState
  };
}

function reportActivity() {
  const now = Date.now();
  if (now - lastSentAt < DEBOUNCE_MS) return;
  lastSentAt = now;

  const snapshot = buildSnapshot();
  // If the page has sensitive fields, we still report that the user is on
  // the page (for time-tracking) but never the underlying data.
  chrome.runtime.sendMessage({ type: "ACTIVITY_EVENT", payload: snapshot });
}

// Fire once on load
reportActivity();

// Debounced DOM mutation watcher — catches SPA navigations, dynamic content
const observer = new MutationObserver(() => reportActivity());
observer.observe(document.body, { childList: true, subtree: true });

// Visibility changes matter for accurate "time on task" measurement
document.addEventListener("visibilitychange", reportActivity);

// SPA route changes (pushState/replaceState don't fire popstate)
const originalPushState = history.pushState;
history.pushState = function (...args) {
  originalPushState.apply(this, args);
  reportActivity();
};
window.addEventListener("popstate", reportActivity);
