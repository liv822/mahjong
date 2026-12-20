# 红中麻将 · 深海奇遇

打开 [手机游戏](https://yunjian-hongzhong-m7r5.precioustangerine6.chatgpt.site/) 或进入 [好友局](https://yunjian-hongzhong-m7r5.precioustangerine6.chatgpt.site/#friends)。单机和好友房的积分分开计算。积分用于游戏内记分。

## 同桌对局

房主创建房间并分享专属链接或二维码，两人入座即可点「两人开局」，另外两家自动由电脑托管。也可以等三到四人到齐再开局。好友对战需要访问联网服务。房间邀请只含随机房间标识。持有邀请的人可以申请入座，请按需分享。面向其他座位的响应会隐藏手牌和牌墙内容。玩家身份凭据保存在各自设备中。

## 语音和头像气泡

进入房间后，第一位好友点「开麦聊天」，其他好友点「加入通话」，首次使用需允许浏览器访问麦克风。全程无需按住。也可以在牌桌上点麦克风加入。开局和出牌不影响通话。点击麦克风切换静音，红色电话键退出通话。说话时头像会有绿色声波。游戏音量会随通话降低。离开房间或关闭页面会结束通话，切入后台先自动静音。返回后请确认麦克风状态。

点击聊天图标可以打字、发送快捷语或单独录语音留言。语音留言长 0.5 至 10 秒，未在通话时可以用波形按钮切换，按住录音，上滑取消，松开或到时发送。好友的消息从头像旁弹出。点文字查看全文，点语音播放，再点可停止。聊天时牌局照常计时，轮到你时点倒计时即可返回。

实时语音只在同桌、主动加入通话的成员间传送。设备优先使用 WebRTC 直连，使用 Cloudflare STUN 协助连接，直连可能向同桌通话者暴露网络地址。直连受限时自动改用游戏服务器中继。浏览器对中继语音分包加密，服务端仅提供最近两秒内的中继分包，替换旧分包并在退出时清理。网络拥堵时会合并发送最多三段 0.2 秒的加密语音。实时语音不加入聊天记录。未授权录音时仍可打字和玩牌。建议在手机系统浏览器打开 HTTPS 邀请链接。

房间在 6 小时无牌局活动后过期。新入座者看不到本次入座前的消息。每桌最多保留 60 条消息，其中语音最多 8 条。最后一人退出即解散并清理，过期记录在后续新建房间时清理。

## 本地开发

推荐 Node.js 24 或更新版本。项目内含画面及配音资源，无需额外下载模型。在线版的牌桌背景、头像和配音分开缓存。以下命令在源码根目录执行。

```sh
npm install
npm run build
node local.mjs
```

打开 http://127.0.0.1:5196/ 。本地数据库运行在内存里，关闭进程后测试房间消失。要模拟好友入座，可以在另一个浏览器配置中打开同一份邀请。直接打开 index.html 可离线玩单机版，联机入口指向线上游戏。

要在本地以 Cloudflare Workers 的静态资源 + API Worker 方式运行，可使用本地 D1：

```sh
npm run build:site
npm run db:migrate:local
npm run workers:dev
```

Wrangler 默认监听 http://localhost:8787/（以命令输出为准），数据写入已忽略的 `.wrangler/state/`。

## 部署到 Cloudflare Workers

仓库使用 **Cloudflare Workers Builds** 自动部署（Workers & Pages 里带「部署命令」的 Git 构建配置），**不使用 GitHub Actions**。连接 GitHub 后，每次 push 到 `main` 都会执行：

1. Cloudflare 安装 `package-lock.json` 锁定的依赖；`.node-version` 将构建环境的 Node.js 固定为 24.22.3。
2. 执行 **Build command** `npm run build:cloudflare`：
   - 校验 `wrangler.toml` 和 Worker 配置；
   - 生成测试产物并运行全部回归测试；
   - 生成并校验 `worker-dist/`（静态文件 + `_worker.js`）。
3. 执行 **Deploy command** `npm run deploy:cloudflare`：仅在 `WORKERS_CI_BRANCH=main` 的构建中执行 `wrangler d1 migrations apply DB --remote --force`，随后执行 `wrangler deploy`，上传 `worker-dist/_worker.js` 和 `worker-dist/` 静态资源，应用 `DB` D1 绑定，并让 `/api/*` 优先进入 Worker。

任一环节失败都会停止，迁移失败时不会发布新版本。**请在 Branch control 关闭 Enable Preview Builds**：当前只配置了一个生产 D1，检查脚本会拒绝非 `main` 的 Workers Builds 构建，避免预览分支误改生产数据库。

> GitHub Actions 部署和 Pages 方案都已移除。此仓库现在使用 Workers 的 `main` + `[assets]` 配置，不能再用 `pages_build_output_dir` 部署。

默认资源名如下；如需改名，同时修改 `wrangler.toml` 的 `name` / `database_name`：

| 资源 | 默认名称 |
| --- | --- |
| Cloudflare Workers 项目 | `liv822-hongzhong-mahjong` |
| D1 数据库 | `hongzhong-mahjong` |

### Cloudflare Workers Builds 配置

1. **确认项目和数据库**

   Worker 名称应与 [wrangler.toml](wrangler.toml) 的 `name` 一致（默认 `liv822-hongzhong-mahjong`）；如果控制台里的 Worker 名称不同，请把 `name` 改成实际名称。D1 数据库名为 `hongzhong-mahjong`，Database ID 已写入配置；重建数据库时，在 [D1 SQL database](https://dash.cloudflare.com/?to=/:account/workers/d1) 创建 `hongzhong-mahjong`，复制 **Database ID** 替换 `wrangler.toml` 中的值并提交。

2. **配置 Build 设置**

   在 [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) 打开已连接 `liv822/mahjong` 的 Worker，进入 **Settings → Build**。核对：

   - Build command：`npm run build:cloudflare`
   - Deploy command：改成 `npm run deploy:cloudflare`（替换默认的 `npx wrangler deploy`）
   - Root directory：`/` 或留空
   - Production branch：`main`
   - Enable Preview Builds：关闭

   这个页面出现「部署命令」是正常的 Workers Builds 界面；不需要也不存在 Pages 的 Build output directory 字段。Worker 的静态资源目录、入口文件和 `/api/*` 路由都来自 `wrangler.toml`。

3. **给 Workers Builds 的 API Token 增加 D1 权限**

   Workers Builds 默认会自动创建并注入一个名为 `Workers Builds` 的 API Token；部署命令已经在用它。为了让部署命令开头的 D1 迁移能执行，请到 Cloudflare 控制台右上角头像 → **Settings → User settings → API credentials → API tokens**，编辑该 `Workers Builds` Token，在 Account 权限中加入 **D1: Edit / D1 Write**。原来的 Workers Scripts: Edit 等权限保持不变。

   如果 `Settings → Build → API token` 中选择的是自定义 Token，也可以直接给那个 Token 增加 **D1: Edit / D1 Write**。不要使用 Global API Key。这个 Token 只用于 Workers Builds 的构建/部署命令，不需要写进仓库，也不要添加到 Worker 的运行时环境变量中。

4. **触发并验证首次部署**

   向 GitHub `main` push 任意提交，或在 Workers Builds 的部署页面点击 **Retry build / Retry deployment**。成功后，在 Worker 的 Overview 页面打开分配的 `*.workers.dev` 地址（如果启用了自定义域名则用你的域名），进入 `/#friends` 创建房间并用另一台设备加入。

   D1 绑定由 `wrangler.toml` 管理：构建成功后在 Worker 的 **Settings → Bindings** 可看到 `DB` 指向你的 D1 数据库。**不要另外手动 Add binding**，也不要把 `DB` 当普通环境变量填写。

   可在 D1 数据库的 Console 中确认迁移记录：

   ```sql
   SELECT name, applied_at FROM d1_migrations ORDER BY id;
   ```

### 后续升级数据库

每次结构变更新增一个按顺序编号的 SQL 文件：

```sh
npx wrangler d1 migrations create DB add_saved_game
```

编辑生成的 `drizzle/0001_*.sql`，先在本地验证，再提交并 push 到 `main`：

```sh
npm run db:migrate:local
git add drizzle
git commit -m "db: add saved game"
git push origin main
```

Cloudflare Workers 的新构建会自动应用远端尚未执行的迁移，成功后再部署。不要修改或重命名已经应用的迁移文件，应追加新文件。

数据库迁移是前向的，代码回滚不会自动回滚 D1。因此迁移应先做向后兼容的扩张（例如先加可空列或新表），等新代码稳定后再在后续迁移中收缩；迁移和发布之间尤其要保证旧代码仍能运行。重大破坏性变更前先导出备份：

```sh
npx wrangler d1 export hongzhong-mahjong --remote --output backup-before-change.sql
```

`backup-*.sql` 已加入 `.gitignore`：导出文件包含房间状态和座位凭据，不要提交或公开发送。若迁移成功但后续发布失败，修复并重试 Workers 构建即可：已迁移步骤会跳过。若 Worker 需要回退，在 Cloudflare 的 Worker Deployments 记录中回滚到上一版本；需要恢复数据时使用 D1 Time Travel 或事先导出的备份。

### 已经手动建过表的 D1

如果旧部署已按更早的说明手动执行过 `drizzle/0000_rooms.sql`，`d1_migrations` 不会自动知道这张表已经存在。启用自动迁移前，只对这样的旧库执行一次基线登记：

```sh
npx wrangler d1 execute DB --remote --command "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL); INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0000_rooms.sql');"
```

全新的 D1 不要执行这段。基线登记后运行一次 `npx wrangler d1 migrations list DB --remote`，应不再列出 `0000_rooms.sql`。

Workers 版使用当前域名生成邀请，只有 `/api/*` 走 Worker，其余页面和媒体由静态资源服务。更换域名时，原域名的浏览器存档和座位凭据不会自动迁移。服务端的房间数据归对应的 D1 数据库所有。

## 回归测试

```sh
node src/rules.test.js
node src/sim-test.js 1000
node room-test.mjs 100
node chat-test.mjs
node mic-test.mjs
node relay-test.mjs
node relay-network.mjs
```

## 代码与素材

- src/rules.js 和 engine.js 计算胡牌、听牌、向听数、概率、倍数及积分。ui.js、tiles.js 和 CSS 负责手牌与桌面。
- src/rooms.js 处理牌局、实时语音信令、临时中继与同桌消息。live.js 管理麦克风与手机交互，links.js 管理 WebRTC 直连，relay.js 管理备用通道，bubbles.js 管理头像气泡。lobby.js、chat.js、recorder.js 分别实现房间界面、消息和 12 kHz 单声道 IMA ADPCM 语音。
- src/sound.js 分别播放牌声和四川话合成配音。src/hits.json 包含七种短促碰撞采样。可选的 tilesound.py 需要 Python 和 NumPy，用来重新生成碰撞采样。
- src/speech.json 包含已生成的 MP3。四川话合成使用 [M5-TTS](https://github.com/ASLP-lab/M5-TTS)，模型权重未随游戏分发。相关技术报告见 Wenhao Li 等人，2026，[M5-TTS](https://aslp-lab.github.io/M5-TTS-Demo-Page/m5-tts-v3.pdf)。
- src/qr.js 使用 Kazuhiko Arase 的 QR Code Generator，MIT 许可。美术生成说明在 src/prompts.txt。
- 独立单文件 Worker 构建由 scripts/compose.cjs 和 scripts/build.sh 生成，产物在 dist/。离线单文件的联机入口由 src/lobby.js 的 publicApp 指定。部署到 Cloudflare Workers 的静态资源与 API 入口由 scripts/worker-site.cjs 输出到 worker-dist/。
