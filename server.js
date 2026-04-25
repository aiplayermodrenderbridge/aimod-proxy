/**
 * AI Players Mod - Bedrock Proxy Server
 * Deployable to Render.com (free tier)
 *
 * Bedrock scripts connect via WebSocket.
 * Proxy forwards requests to Puter/OpenRouter API.
 */

const WebSocket = require('ws');
const https = require('https');
const http = require('http');

const PORT = process.env.PORT || 3001;

// ── Config (set these as Environment Variables on Render) ─────────────────────
const PUTER_TOKEN = process.env.PUTER_TOKEN || "";
const OPENROUTER_KEY = process.env.OPENROUTER_KEY || "";

// Render needs an HTTP server to stay alive
const httpServer = http.createServer((req, res) => {
  res.writeHead(200);
  res.end("AI Players Mod Proxy - Running!");
});

const wss = new WebSocket.Server({ server: httpServer });

console.log(`[AI Mod Proxy] Starting on port ${PORT}...`);

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress;
  console.log(`[AI Mod Proxy] Client connected from ${ip}`);

  ws.on('message', async (data) => {
    let req;
    try {
      req = JSON.parse(data.toString());
      const { id, model, messages } = req;
      console.log(`[AI Mod Proxy] Query: model=${model}`);
      const reply = await queryAI(model, messages);
      ws.send(JSON.stringify({ id, reply }));
    } catch(e) {
      console.error('[AI Mod Proxy] Error:', e.message);
      ws.send(JSON.stringify({ id: req?.id, reply: `(AI error: ${e.message})` }));
    }
  });

  ws.on('close', () => console.log('[AI Mod Proxy] Client disconnected'));
  ws.on('error', (e) => console.error('[AI Mod Proxy] WS error:', e.message));
});

async function queryAI(model, messages) {
  if (PUTER_TOKEN) return callPuter(model, messages);
  if (OPENROUTER_KEY) return callOpenRouter(model, messages);
  return "No API key set! Add PUTER_TOKEN or OPENROUTER_KEY in Render environment variables.";
}

function callPuter(model, messages) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ model, messages, max_tokens: 300 });
    const options = {
      hostname: 'api.puter.com',
      path: '/puterai/openai/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${PUTER_TOKEN}`,
        'Content-Length': Buffer.byteLength(body)
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.choices?.[0]?.message?.content || "(no response)");
        } catch(e) { resolve(data.substring(0, 200)); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function callOpenRouter(model, messages) {
  // Map to free models if needed
  const freeModel = model.includes(":free") ? model : model + ":free";
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ model: freeModel, messages, max_tokens: 300 });
    const options = {
      hostname: 'openrouter.ai',
      path: '/api/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENROUTER_KEY}`,
        'HTTP-Referer': 'https://minecraft-aimod.local',
        'Content-Length': Buffer.byteLength(body)
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.choices?.[0]?.message?.content || "(no response)");
        } catch(e) { resolve(data.substring(0, 200)); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

httpServer.listen(PORT, () => {
  console.log(`[AI Mod Proxy] Ready on port ${PORT}!`);
  console.log(`[AI Mod Proxy] Puter: ${PUTER_TOKEN ? "✓ configured" : "✗ not set"}`);
  console.log(`[AI Mod Proxy] OpenRouter: ${OPENROUTER_KEY ? "✓ configured" : "✗ not set"}`);
});
