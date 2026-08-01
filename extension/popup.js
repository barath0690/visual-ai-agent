const toggle = document.getElementById("monitoringToggle");
const statusBox = document.getElementById("statusBox");
const blocklistBox = document.getElementById("blocklist");
const saveBtn = document.getElementById("saveBlocklist");

async function refresh() {
  const { monitoringEnabled = true, blocklist = [], eventQueue = [] } =
    await chrome.storage.local.get(["monitoringEnabled", "blocklist", "eventQueue"]);

  toggle.checked = monitoringEnabled;
  blocklistBox.value = blocklist.join("\n");
  statusBox.textContent = monitoringEnabled
    ? `Monitoring on — ${eventQueue.length} event(s) queued for the next sync.`
    : "Monitoring paused. No activity is being captured.";
}

toggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ monitoringEnabled: toggle.checked });
  refresh();
});

saveBtn.addEventListener("click", async () => {
  const lines = blocklistBox.value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  await chrome.storage.local.set({ blocklist: lines });
  statusBox.textContent = "Blocklist saved.";
});

refresh();
