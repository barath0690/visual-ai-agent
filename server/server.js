require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./db");
const ingestRouter = require("./routes/ingest");

const app = express();
const PORT = process.env.PORT || 3000;

db.init();

app.use(cors());
app.use(express.json({ limit: "10mb" })); // screenshots are base64, need higher limit

app.use("/api", ingestRouter);

app.get("/health", (req, res) => res.json({ status: "ok" }));

// Minimal dashboard so you can see captured data without a DB client
app.get("/", (req, res) => {
  res.send(`<!DOCTYPE html>
<html>
<head>
<title>Visual AI Agent — Dashboard</title>
<style>
  body { font-family: -apple-system, sans-serif; max-width: 900px; margin: 40px auto; color: #222; }
  h1 { font-size: 20px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { text-align: left; padding: 8px; border-bottom: 1px solid #eee; font-size: 13px; }
  th { color: #666; font-weight: 500; }
  .cat { display: inline-block; padding: 2px 8px; border-radius: 10px; background: #e6f1fb; color: #0c447c; font-size: 11px; }
</style>
</head>
<body>
  <h1>Visual AI Agent — Activity Dashboard</h1>
  <p>Semantic activity summaries generated from captured browser events.</p>
  <table id="tbl"><thead><tr><th>Time</th><th>Category</th><th>Activity</th><th>Source URL</th></tr></thead><tbody></tbody></table>
  <script>
    async function load() {
      const res = await fetch('/api/activities?limit=50');
      const rows = await res.json();
      const tbody = document.querySelector('#tbl tbody');
      tbody.innerHTML = rows.map(r => \`<tr>
        <td>\${new Date(r.ts).toLocaleTimeString()}</td>
        <td><span class="cat">\${r.category}</span></td>
        <td>\${r.activity_text}</td>
        <td>\${r.sessionUrl || ''}</td>
      </tr>\`).join('');
    }
    load();
    setInterval(load, 5000);
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`Visual AI Agent server running at http://localhost:${PORT}`);
  console.log(`Dashboard: http://localhost:${PORT}`);
  console.log(`Ingestion endpoint: POST http://localhost:${PORT}/api/events`);
});
