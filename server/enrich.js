// Turns a raw event into a semantic activity summary.
//
// If ANTHROPIC_API_KEY is set in .env, screenshot events are sent to Claude
// for real vision-based interpretation. Otherwise (and always for non-
// screenshot events) we fall back to a cheap rule-based classifier so the
// whole pipeline still works out of the box with zero configuration.

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const ANTHROPIC_MODEL = "claude-sonnet-4-6";

function ruleBasedCategory(url = "") {
  const rules = [
    { pattern: /github\.com|gitlab\.com|stackoverflow\.com|localhost/, category: "coding", label: "Working in a code/dev tool" },
    { pattern: /docs\.google|notion\.so|confluence/, category: "documentation", label: "Reading or editing documentation" },
    { pattern: /amazon\.|ebay\.|shop|cart|checkout/, category: "shopping", label: "Browsing or checking out on a shopping site" },
    { pattern: /mail\.google|outlook|gmail/, category: "email", label: "Reading or writing email" },
    { pattern: /youtube\.com|netflix\.com|twitch\.tv/, category: "entertainment", label: "Watching video content" },
    { pattern: /slack\.com|teams\.microsoft/, category: "communication", label: "Messaging in a team chat tool" }
  ];
  const match = rules.find((r) => r.pattern.test(url));
  return match || { category: "general_browsing", label: "Browsing a webpage" };
}

async function enrichWithVisionModel(screenshotDataUrl, url) {
  if (!ANTHROPIC_API_KEY) return null;

  try {
    const base64 = screenshotDataUrl.split(",")[1];
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 200,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: "image/jpeg", data: base64 }
              },
              {
                type: "text",
                text: `This is a screenshot from ${url}. In one short sentence, describe what task the user appears to be doing. Then on a new line, give a single-word category tag (e.g. coding, shopping, email, documentation, entertainment, communication, general_browsing). Respond with ONLY the sentence and the tag, nothing else.`
              }
            ]
          }
        ]
      })
    });

    const data = await response.json();
    const text = (data.content || []).map((c) => c.text || "").join("\n").trim();
    const [activityLine, categoryLine] = text.split("\n").map((s) => s.trim());
    return {
      activity: activityLine || "Unable to interpret screen",
      category: (categoryLine || "general_browsing").toLowerCase(),
      confidence: 0.85,
      model: ANTHROPIC_MODEL
    };
  } catch (err) {
    console.error("Vision enrichment failed, falling back to rules:", err.message);
    return null;
  }
}

async function enrichEvent(event) {
  if (event.type === "screenshot" && ANTHROPIC_API_KEY) {
    const visionResult = await enrichWithVisionModel(event.screenshot, event.url);
    if (visionResult) {
      return {
        sessionUrl: event.url,
        activity_text: visionResult.activity,
        category: visionResult.category,
        confidence: visionResult.confidence,
        model_version: visionResult.model,
        ts: event.ts
      };
    }
  }

  const { category, label } = ruleBasedCategory(event.url);
  return {
    sessionUrl: event.url,
    activity_text: label,
    category,
    confidence: 0.5,
    model_version: "rule-based-fallback",
    ts: event.ts
  };
}

module.exports = { enrichEvent };
