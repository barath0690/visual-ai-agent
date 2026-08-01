const express = require("express");
const router = express.Router();
const db = require("../db");
const { enrichEvent } = require("../enrich");

// POST /api/events — receives a batch of events from the extension
router.post("/events", async (req, res) => {
  const { events } = req.body;

  if (!Array.isArray(events) || events.length === 0) {
    return res.status(400).json({ error: "events must be a non-empty array" });
  }

  // 1. Store raw events (audit trail / debugging layer)
  const stored = db.appendRawEvents(events);

  // 2. Enrich a representative subset into the semantic layer.
  //    In production you'd sample/dedupe (e.g. via perceptual hash) rather
  //    than enrich every single event — kept simple here for clarity.
  const enrichedResults = [];
  for (const event of stored) {
    const summary = await enrichEvent(event);
    enrichedResults.push(db.appendActivitySummary(summary));
  }

  res.json({
    stored: stored.length,
    enriched: enrichedResults.length
  });
});

// GET /api/activities — semantic layer, most recent first
router.get("/activities", (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;
  res.json(db.getActivitySummaries({ limit }));
});

// GET /api/raw-events — raw audit layer, most recent first
router.get("/raw-events", (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;
  res.json(db.getRawEvents({ limit }));
});

module.exports = router;
