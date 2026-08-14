/**
 * Cloudflare Worker API & D1 Database Controller (src/worker.js)
 */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Set CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Auto-initialize D1 tables if database binding exists
      if (env.DB) {
        await initTables(env.DB);
      }

      // API 1: Get App Game State
      if (pathname === '/api/state' && request.method === 'GET') {
        if (!env.DB) {
          return Response.json({ status: 'ok', data: null }, { headers: corsHeaders });
        }
        const { results } = await env.DB.prepare("SELECT data FROM game_state WHERE id = 'main' LIMIT 1").all();
        const data = results && results.length > 0 ? JSON.parse(results[0].data) : null;
        return Response.json({ status: 'ok', data }, { headers: corsHeaders });
      }

      // API 2: Save App Game State
      if (pathname === '/api/state' && request.method === 'POST') {
        const body = await request.json();
        if (env.DB) {
          await env.DB.prepare(
            "INSERT INTO game_state (id, data, updated_at) VALUES ('main', ?, CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP"
          ).bind(JSON.stringify(body)).run();
        }
        return Response.json({ status: 'ok', message: 'Saved to D1 Database' }, { headers: corsHeaders });
      }

      // API 3: Fetch Chat Logs
      if (pathname === '/api/logs' && request.method === 'GET') {
        if (!env.DB) {
          return Response.json({ status: 'ok', logs: [] }, { headers: corsHeaders });
        }
        const { results } = await env.DB.prepare("SELECT * FROM chat_logs ORDER BY id ASC").all();
        return Response.json({ status: 'ok', logs: results || [] }, { headers: corsHeaders });
      }

      // API 4: Log Player Question & AI Response
      if (pathname === '/api/chat-log' && request.method === 'POST') {
        const body = await request.json();
        if (env.DB) {
          await env.DB.prepare(
            "INSERT INTO chat_logs (time, question, answer, flagged) VALUES (?, ?, ?, ?)"
          ).bind(body.time || '', body.question || '', body.answer || '', body.flagged ? 1 : 0).run();
        }
        return Response.json({ status: 'ok', message: 'Logged to D1 Database' }, { headers: corsHeaders });
      }

      // API 5: Clear Logs
      if (pathname === '/api/clear-logs' && request.method === 'POST') {
        if (env.DB) {
          await env.DB.prepare("DELETE FROM chat_logs").run();
        }
        return Response.json({ status: 'ok', message: 'Cleared logs' }, { headers: corsHeaders });
      }

      // Default static asset handler
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });

    } catch (err) {
      return Response.json({ status: 'error', error: err.message }, { status: 500, headers: corsHeaders });
    }
  }
};

async function initTables(db) {
  try {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS game_state (
        id TEXT PRIMARY KEY,
        data TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS chat_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        time TEXT,
        question TEXT,
        answer TEXT,
        flagged INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch (e) {
    console.error("D1 init error:", e);
  }
}
