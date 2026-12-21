// 糖果风暴全球排行榜后端（Cloudflare Pages Functions + D1）
// 放在 Pages 项目根目录 functions/api/candyburst-leaderboard.js
// 需要在 Pages 项目设置里绑定 D1，绑定名 DB，并先执行 schema.sql 建表。
// 接口：
//   GET  /api/candyburst-leaderboard?limit=50&player_id=xxx  -> { entries:[...], me:{...}|null }
//   POST /api/candyburst-leaderboard {name, score, level, player_id}
//        -> { ok, updated, best_score, rank }  （每位玩家只保留历史最佳分）
// 需要 D1 绑定名：DB，并先执行 schema.sql 建表。

const ALLOWED_ORIGINS = new Set([
  "https://gemengx.pages.dev",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

const MAX_SCORE = 10_000_000; // 合理性上限，防乱刷
const MAX_LEVEL = 999;

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : "https://gemengx.pages.dev";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(request) },
  });
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cleanName(raw) {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 16);
  if (!name) return null;
  if (/https?:|www\.|\.com|\.cn/i.test(name)) return null; // 昵称里不许打广告链接
  return name;
}

async function handleGet(request, env) {
  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
  const playerId = (url.searchParams.get("player_id") || "").slice(0, 64);

  const { results } = await env.DB.prepare(
    "SELECT player_id, name, score, level, updated_at FROM candyburst_scores ORDER BY score DESC, updated_at ASC LIMIT ?"
  ).bind(limit).all();

  const entries = results.map((r, i) => ({ rank: i + 1, ...r }));

  let me = null;
  if (playerId) {
    const row = await env.DB.prepare(
      "SELECT player_id, name, score, level, updated_at FROM candyburst_scores WHERE player_id = ?"
    ).bind(playerId).first();
    if (row) {
      const better = await env.DB.prepare(
        "SELECT COUNT(*) AS c FROM candyburst_scores WHERE score > ?"
      ).bind(row.score).first();
      me = { ...row, rank: better.c + 1 };
    }
  }
  return json(request, { entries, me });
}

async function handlePost(request, env) {
  let body;
  try { body = await request.json(); } catch { return json(request, { error: "请求格式不对" }, 400); }

  const name = cleanName(body.name);
  const score = Number(body.score);
  const level = Number(body.level);
  const playerId = typeof body.player_id === "string" ? body.player_id.slice(0, 64) : "";

  if (!name) return json(request, { error: "昵称不合法" }, 400);
  if (!playerId || playerId.length < 8) return json(request, { error: "玩家标识缺失" }, 400);
  if (!Number.isInteger(score) || score <= 0 || score > MAX_SCORE)
    return json(request, { error: "分数不合理" }, 400);
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL)
    return json(request, { error: "关卡不合理" }, 400);

  // 频率限制：同一 IP 每分钟最多提交 10 次（只存哈希，不存原始 IP）
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await sha256(ip);
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS c FROM candyburst_submits WHERE ip_hash = ? AND created_at > datetime('now','-1 minute')"
  ).bind(ipHash).first();
  if (recent.c >= 10) return json(request, { error: "提交太频繁了，歇一分钟" }, 429);
  await env.DB.prepare("INSERT INTO candyburst_submits (ip_hash) VALUES (?)").bind(ipHash).run();

  const existing = await env.DB.prepare(
    "SELECT score FROM candyburst_scores WHERE player_id = ?"
  ).bind(playerId).first();

  let updated = false;
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO candyburst_scores (player_id, name, score, level) VALUES (?, ?, ?, ?)"
    ).bind(playerId, name, score, level).run();
    updated = true;
  } else if (score > existing.score) {
    await env.DB.prepare(
      "UPDATE candyburst_scores SET name = ?, score = ?, level = ?, updated_at = datetime('now') WHERE player_id = ?"
    ).bind(name, score, level, playerId).run();
    updated = true;
  } else {
    // 没破纪录也更新昵称，方便玩家改名
    await env.DB.prepare(
      "UPDATE candyburst_scores SET name = ? WHERE player_id = ?"
    ).bind(name, playerId).run();
  }

  const best = updated ? score : existing.score;
  const better = await env.DB.prepare(
    "SELECT COUNT(*) AS c FROM candyburst_scores WHERE score > ?"
  ).bind(best).first();

  return json(request, { ok: true, updated, best_score: best, rank: better.c + 1 });
}

export async function onRequest(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders(request) });
    if (url.pathname !== "/api/candyburst-leaderboard")
      return json(request, { error: "not found" }, 404);
    if (!env.DB) return json(request, { error: "数据库未绑定（需要 D1 绑定 DB）" }, 500);
    try {
      if (request.method === "GET") return await handleGet(request, env);
      if (request.method === "POST") return await handlePost(request, env);
      return json(request, { error: "method not allowed" }, 405);
    } catch (e) {
      return json(request, { error: "服务器出错，请稍后再试" }, 500);
    }
  }
