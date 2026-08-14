/**
 * Cloudflare Pages Functions API Router (functions/api/[[path]].js)
 * Connects Cloudflare Pages directly to D1 Database & API endpoints
 */

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const db = env.DB || env.enigmafia_db;

    if (db) {
      await initTables(db);
    }

    // API 1: Get Game State
    if (pathname === '/api/state' && request.method === 'GET') {
      if (!db) return Response.json({ status: 'ok', data: null }, { headers: corsHeaders });
      const { results } = await db.prepare("SELECT data FROM game_state WHERE id = 'main' LIMIT 1").all();
      const data = results && results.length > 0 ? JSON.parse(results[0].data) : null;
      return Response.json({ status: 'ok', data }, { headers: corsHeaders });
    }

    // API 2: Save Game State
    if (pathname === '/api/state' && request.method === 'POST') {
      const body = await request.json();
      if (db) {
        await db.prepare(
          "INSERT INTO game_state (id, data, updated_at) VALUES ('main', ?, CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP"
        ).bind(JSON.stringify(body)).run();
      }
      return Response.json({ status: 'ok', message: 'Saved' }, { headers: corsHeaders });
    }

    // API 3: Get Visitor Logs
    if (pathname === '/api/logs' && request.method === 'GET') {
      if (!db) return Response.json({ status: 'ok', logs: [] }, { headers: corsHeaders });
      const { results } = await db.prepare("SELECT * FROM chat_logs ORDER BY id ASC").all();
      return Response.json({ status: 'ok', logs: results || [] }, { headers: corsHeaders });
    }

    // API 4: Log Visitor Chat Question
    if (pathname === '/api/chat-log' && request.method === 'POST') {
      const body = await request.json();
      if (db) {
        await db.prepare(
          "INSERT INTO chat_logs (time, question, answer, flagged) VALUES (?, ?, ?, ?)"
        ).bind(body.time || '', body.question || '', body.answer || '', body.flagged ? 1 : 0).run();
      }
      return Response.json({ status: 'ok', message: 'Logged' }, { headers: corsHeaders });
    }

    // API 5: Clear Visitor Logs
    if (pathname === '/api/clear-logs' && request.method === 'POST') {
      if (db) {
        await db.prepare("DELETE FROM chat_logs").run();
      }
      return Response.json({ status: 'ok', message: 'Cleared' }, { headers: corsHeaders });
    }

    return Response.json({ status: 'error', error: 'Endpoint not found' }, { status: 404, headers: corsHeaders });

  } catch (err) {
    return Response.json({ status: 'error', error: err.message }, { status: 500, headers: corsHeaders });
  }
}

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
    console.error("Pages Functions D1 init error:", e);
  }
}
