// 本地测试排行榜后端：用 node:sqlite 模拟 D1，跑通提交/查询/破纪录/校验
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "../worker/src/index.js";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));

const DB = {
  prepare(sql) {
    const stmt = db.prepare(sql);
    let args = [];
    return {
      bind(...a) { args = a; return this; },
      async all() { return { results: stmt.all(...args) }; },
      async first() { return stmt.get(...args) ?? null; },
      async run() { stmt.run(...args); return { success: true }; },
    };
  },
};
const env = { DB };
const base = "https://gemengx.pages.dev/api/candyburst-leaderboard";
const post = (body) => worker.fetch(new Request(base, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "https://gemengx.pages.dev", "CF-Connecting-IP": "1.2.3.4" },
  body: JSON.stringify(body),
}), env);
const get = (qs) => worker.fetch(new Request(base + qs, {
  headers: { Origin: "https://gemengx.pages.dev" },
}), env);

let r = await (await post({ name: "老马", score: 4120, level: 1, player_id: "player-aaaa-1111" })).json();
console.log("submit1", r);
r = await (await post({ name: "小糖", score: 5800, level: 2, player_id: "player-bbbb-2222" })).json();
console.log("submit2", r);
r = await (await post({ name: "老马", score: 3000, level: 1, player_id: "player-aaaa-1111" })).json();
console.log("submit lower (should keep best 4120, updated=false)", r);
r = await (await post({ name: "老马", score: 99999999, level: 1, player_id: "player-aaaa-1111" })).json();
console.log("submit absurd score (should reject)", r);
r = await (await get("?limit=50&player_id=player-aaaa-1111")).json();
console.log("leaderboard", JSON.stringify(r, null, 1));
