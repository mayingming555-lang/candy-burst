# 糖果风暴 · 全球排行榜部署说明

## 这是什么

原游戏是单文件 HTML（JS/CSS/图片/音乐全部内联），已从线上
https://gemengx.pages.dev/candyburst/ 恢复下来，未改动游戏逻辑，
只在 `site/candyburst/index.html` 末尾注入了排行榜代码：

- 右上角导航新增 🏆 按钮，点开看全球 TOP 50 和自己的排名
- 游戏结束结算弹窗里新增昵称输入 +「提交成绩」按钮
- 每位玩家只保留历史最佳分（浏览器生成 player_id 存 localStorage）
- 后端校验分数上限、关卡范围、昵称广告链接，并做 IP 频率限制

后端接口（二选一部署）：

- `GET  /api/candyburst-leaderboard?limit=50&player_id=xxx`
- `POST /api/candyburst-leaderboard`，body：`{name, score, level, player_id}`

数据库用 Cloudflare D1（免费额度足够），建表脚本 `schema.sql`。

## 方案 A（推荐）：独立 Worker 后端 + 只更新游戏页面

好处：不动 gemengx 项目里其他游戏，后端单独部署。

1. 登录 Cloudflare，安装 wrangler：`npm i -g wrangler && wrangler login`
2. 建数据库：`npx wrangler d1 create candyburst-leaderboard`
   把输出的 `database_id` 填进 `worker/wrangler.toml`
3. 建表：`npx wrangler d1 execute candyburst-leaderboard --remote --file=schema.sql`
4. 部署后端：`cd worker && npx wrangler deploy`
   得到地址如 `https://candyburst-leaderboard.你的子域.workers.dev`
5. 打开 `site/candyburst/index.html`，找到
   `window.CANDY_LEADERBOARD_API = ... "/api/candyburst-leaderboard"`
   改成 `https://candyburst-leaderboard.你的子域.workers.dev/api/candyburst-leaderboard`
6. 把修改后的 `candyburst/index.html` 更新到 gemengx 的 Pages 项目里
   （Git 仓库就提交这个文件；直接上传的项目见下方警告）

## 方案 B：Pages Functions（同域接口）

如果 gemengx 项目是从本地文件夹/Git 部署的整个站点：

1. 把 `pages-functions/functions/api/candyburst-leaderboard.js`
   放到项目根目录的 `functions/api/candyburst-leaderboard.js`
2. 在 Pages 项目设置 → 绑定（Bindings）里添加 D1 数据库，绑定名 `DB`
3. 对该 D1 执行 `schema.sql` 建表
4. 用 `site/candyburst/index.html` 替换原来的 `candyburst/index.html`
   （前端默认请求同域 `/api/candyburst-leaderboard`，不用改）
5. 重新部署

## ⚠️ 重要警告

gemengx.pages.dev 根目录还有很多其他游戏。**不要**只把 `site/`
文件夹部署到 gemengx 项目上，那会把其他游戏全部覆盖掉。
更新时只替换 `candyburst/index.html` 这一个文件（和新增 functions），
其余文件保持原样。

## 本地验证

- 后端逻辑已用模拟 D1 跑通：提交、破纪录保留最佳、排名计算、
  超限分数拒绝。复跑：`node tools/test-backend.mjs`
- 前端注入代码在 `tools/leaderboard-snippet.html`，与游戏原代码完全隔离，
  游戏更新版本后把这段重新注入到 `</body>` 前即可。

## 防刷说明

纯前端游戏分数无法做到绝对防伪造。当前已做：分数/关卡合理性上限、
每人只留最佳分、IP 每分钟提交次数限制、昵称过滤。
如发现刷分，可在 D1 里直接删对应 player_id 的记录。
