-- 糖果风暴全球排行榜建表（Cloudflare D1）
CREATE TABLE IF NOT EXISTS candyburst_scores (
  player_id  TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  score      INTEGER NOT NULL,
  level      INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_candyburst_score ON candyburst_scores (score DESC);

-- 提交频率限制用（只存 IP 哈希）
CREATE TABLE IF NOT EXISTS candyburst_submits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_candyburst_submits ON candyburst_submits (ip_hash, created_at);
