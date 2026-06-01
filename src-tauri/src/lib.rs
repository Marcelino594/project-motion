use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

// ─────────────────────────────────────────────────────────────
//  Request / Response shapes for the Gemini API
// ─────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct GeminiRequest {
    contents: Vec<GeminiContent>,
    #[serde(rename = "generationConfig")]
    generation_config: GenerationConfig,
}

#[derive(Serialize)]
struct GeminiContent {
    role: String,
    parts: Vec<GeminiPart>,
}

#[derive(Serialize)]
struct GeminiPart {
    text: String,
}

#[derive(Serialize)]
struct GenerationConfig {
    temperature: f32,
    #[serde(rename = "maxOutputTokens")]
    max_output_tokens: u32,
    #[serde(rename = "responseMimeType")]
    response_mime_type: String,
}

#[derive(Deserialize)]
struct GeminiResponse {
    candidates: Vec<GeminiCandidate>,
}

#[derive(Deserialize)]
struct GeminiCandidate {
    content: GeminiResponseContent,
}

#[derive(Deserialize)]
struct GeminiResponseContent {
    parts: Vec<GeminiResponsePart>,
}

#[derive(Deserialize)]
struct GeminiResponsePart {
    text: String,
}

// ─────────────────────────────────────────────────────────────
//  System prompt — forces the model to return strict JSON only
// ─────────────────────────────────────────────────────────────
const SYSTEM_PROMPT: &str = r##"
You are a motion-graphics scene parser for a professional PixiJS/GSAP animation engine.
The user will give you a natural-language description of a scene.
Your ONLY job is to parse it and return a single valid JSON object — nothing else.
No markdown, no backticks, no prose. Only the raw JSON.

The JSON schema is:
{
  "shape":          string,   // One of: circle, square, triangle, star, heart, polygon, rectangle, rocket, car, moon, sun, fire, snowflake, cloud, crown, lightning, shield, text
  "color":          string,   // One of: red, blue, green, yellow, purple, orange, pink, cyan, white, black, neon
  "hexColor":       string,   // 6-digit hex with # prefix matching the color, e.g. "#FF3B30"
  "animation":      string,   // One of: popIn, spin, hover, bounce, pulse, wiggle, flicker, gravityBounce, elasticSnap, tornado, orbit, pendulum, sineWave, zigzag, breathe, meteor, heartbeat, figure8, fadeIn, fade, slideFromLeft, slideFromRight, slideFromTop, slideFromBottom, rubberBand, lissajous
  "position":       string,   // One of: top, bottom, left, right, center, top-left, top-right, bottom-left, bottom-right
  "size":           string,   // One of: tiny, small, normal, large, huge
  "speed":          string,   // One of: very slow, slow, normal, fast, very fast
  "count":          number,   // How many objects (1–100)
  "layout":         string,   // One of: single, scatter, grid, spiral, row
  "isContained":    boolean,  // true if objects must stay inside the canvas
  "background":     string | null,  // One of: midnight, sunset, ocean, forest, cyberpunk, vaporwave, aurora, fire, ice, neon, retro, pastel, null
  "text":           string | null   // The literal text to display if shape is "text", else null
}

Rules:
- Use your best guess for missing fields; never leave out a key.
- If count > 1 and no layout is specified, use "scatter".
- If the user mentions "contained", "inside", "keep in bounds" etc., set isContained=true.
- Match animation names EXACTLY from the list above.
- Return ONLY the JSON object. No explanation.
"##;

// ─────────────────────────────────────────────────────────────
//  ask_ai — Tauri invoke command
#[tauri::command]
async fn ask_ai(user_prompt: String, api_key: String) -> Result<Value, String> {
    if api_key.trim().is_empty() {
        return Err("API Key is required".to_string());
    }

    let model = "gemini-2.0-flash";
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );

    let request_body = GeminiRequest {
        contents: vec![
            GeminiContent {
                role: "user".into(),
                parts: vec![GeminiPart {
                    // Prepend system instructions as the first user message
                    text: format!(
                        "{}\n\nUser scene description: {}",
                        SYSTEM_PROMPT, user_prompt
                    ),
                }],
            },
        ],
        generation_config: GenerationConfig {
            temperature: 0.2,         // Low temp → deterministic JSON
            max_output_tokens: 512,
            response_mime_type: "application/json".into(),
        },
    };

    // Build a one-shot reqwest client (no connection pool needed)
    let client = reqwest::Client::builder()
        .use_rustls_tls()
        .build()
        .map_err(|e| format!("HTTP client build error: {}", e))?;

    let response = client
        .post(&url)
        .json(&request_body)
        .send()
        .await
        .map_err(|e| format!("Gemini API request failed: {}", e))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Gemini API returned {}: {}", status, body));
    }

    let gemini_resp: GeminiResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to deserialise Gemini response: {}", e))?;

    // Extract the text from the first candidate
    let raw_text = gemini_resp
        .candidates
        .into_iter()
        .next()
        .and_then(|c| c.content.parts.into_iter().next())
        .map(|p| p.text)
        .ok_or_else(|| "Empty response from Gemini".to_string())?;

    // Strip markdown code fences if the model ignores our MIME type instruction
    let cleaned = raw_text
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    // Parse and return as a serde_json Value so the frontend gets a real object
    let parsed: Value = serde_json::from_str(cleaned)
        .map_err(|e| format!("AI returned invalid JSON: {} — raw: {}", e, cleaned))?;

    Ok(parsed)
}

// ─────────────────────────────────────────────────────────────
//  Tauri app entry point
// ─────────────────────────────────────────────────────────────
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![greet, ask_ai])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

// Keep original greet for compatibility
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}
