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

要在本地运行与 Pages 相同的 `_worker.js` 环境，可使用本地 D1：

```sh
npm run build:pages
npm run db:migrate:local
npm run pages:dev
```

Wrangler 默认监听 http://localhost:8788/，数据写入已忽略的 `.wrangler/state/`。`wrangler.toml` 中的全零 `database_id` 只用于这种本地模式，不能用于部署。

## 部署到 Cloudflare Pages

仓库包含 `wrangler.toml`、`drizzle/` 迁移和 [GitHub Actions 工作流](.github/workflows/deploy-pages.yml)。**推荐使用 GitHub Actions 直传 Pages**：每次 push 到 `main`，或手动运行 Actions 中的 `Deploy Cloudflare Pages`，会按以下顺序执行：

1. 检查 `wrangler.toml`、D1 ID 和 GitHub Secrets 是否已配置。
2. `npm ci`，运行全部回归测试，再生成并校验 `pages-dist/`。
3. 对远端 D1 执行 `wrangler d1 migrations apply DB --remote --force`，只应用尚未记录的 `drizzle/*.sql`。
4. 用 `wrangler pages deploy` 上传 Pages；`wrangler.toml` 同时声明 Pages 的 `DB` D1 绑定。

任一步失败都会停止，迁移失败时不会继续发布。并发组 `cloudflare-pages-production` 会把生产部署排队，避免两次迁移或部署同时进行。工作流只在 `main` 上运行，其他分支和 PR 不会读取生产密钥或触碰生产 D1。

> 不要同时启用「Cloudflare Pages 连接 Git 仓库」和本 GitHub Actions 工作流，否则每次 push 会触发两条自动部署。下面按 Direct Upload 项目说明。

默认资源名如下；如需改名，同时修改 `wrangler.toml` 的 `name` / `database_name`，并在创建命令中使用同样的名称：

| 资源 | 默认名称 |
| --- | --- |
| Cloudflare Pages 项目 | `liv822-hongzhong-mahjong` |
| D1 数据库 | `liv822-hongzhong-mahjong-db` |

### 一次性配置

以下命令在本机项目根目录执行。Wrangler 已作为项目的开发依赖安装，版本在 [package.json](package.json) 中固定。

1. **登录 Cloudflare 并创建 D1**

   ```sh
   npm install
   npx wrangler login
   npx wrangler d1 create liv822-hongzhong-mahjong-db --location apac
   ```

   把命令返回的 `database_id` 填入 [wrangler.toml](wrangler.toml)，替换全零 UUID。`--location apac` 适合亚太访问，可按主要用户所在地改用 `wnam`、`weur` 等；位置提示创建后不能直接改。如果名称已被占用，换一个名字并同步修改 `wrangler.toml` 的 `database_name`。

2. **创建 Pages 项目**

   ```sh
   npx wrangler pages project create liv822-hongzhong-mahjong --production-branch main
   ```

   在 Cloudflare 控制台选择 Direct Upload 创建也可以。若项目已经存在则跳过；如果已有项目连接了 Git 自动构建，建议新建一个 Direct Upload 项目，或停用那套 Git 自动部署，避免重复发布和迁移竞争。

3. **添加 GitHub Actions Secrets**

   在 GitHub 仓库的 `Settings → Secrets and variables → Actions` 新建两个 Repository secret：

   - `CLOUDFLARE_API_TOKEN`：Cloudflare 控制台 `My Profile → API Tokens → Create Token → Custom token`。给予目标账号的 **Cloudflare Pages: Edit** 和 **D1: Edit** 权限即可（API 权限名分别为 Pages Write、D1 Write）。
   - `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 控制台账号首页可看到的 Account ID，也可运行 `npx wrangler whoami` 查看。

   只需 Repository secrets，不需要把 ID、Token 写进仓库。

4. **推送配置，触发首次部署**

   提交 `wrangler.toml`（其中是实际的 D1 ID）及工作流改动后 push 到 `main`。也可以在 GitHub 的 `Actions → Deploy Cloudflare Pages → Run workflow` 手动运行。

   首次运行会在空 D1 上自动创建 `d1_migrations`、`rooms` 和 `expiry_idx`；**不要先手动执行 `drizzle/0000_rooms.sql`**。以后无需在控制台手动建表。

5. **验证**

   工作流变绿后，打开 `https://liv822-hongzhong-mahjong.pages.dev/#friends`，创建房间并用另一台设备加入。D1 中应能看到 `rooms`、`d1_migrations` 表。也可在已登录 Cloudflare 的本机执行：

   ```sh
   npx wrangler d1 migrations list DB --remote
   npx wrangler d1 execute DB --remote --command "SELECT name, applied_at FROM d1_migrations;"
   ```

### 后续升级数据库

每次结构变更新增一个按顺序编号的 SQL 文件，例如：

```sh
npx wrangler d1 migrations create DB add_saved_game
```

编辑新生成的 `drizzle/0001_*.sql` 后，先在本地验证，再提交并 push 到 `main`：

```sh
npm run db:migrate:local
npm run db:migrate:remote   # 可选：立即验证远端迁移；CI 会再检查，已应用的迁移不会重复执行
git add drizzle
git commit -m "db: add saved game"
git push origin main
```

工作流会按文件名顺序应用尚未执行的迁移，并在成功后继续发布。迁移由 Cloudflare 的 `d1_migrations` 表记录，**不要修改或重命名已经应用的迁移文件**，应追加新文件。

数据库迁移是前向的，代码回滚不会自动回滚 D1。因此迁移应先做向后兼容的扩张（例如先加可空列或新表），等新代码稳定后再在后续迁移中收缩；迁移和发布之间尤其要保证旧代码仍能运行。重大破坏性变更前先导出备份：

```sh
npx wrangler d1 export liv822-hongzhong-mahjong-db --remote --output backup-before-change.sql
```

`backup-*.sql` 已加入 `.gitignore`：导出文件包含房间状态和座位凭据，不要提交或公开发送。若迁移成功但 Pages 发布失败，修复后重新运行工作流即可：已迁移步骤会跳过，Pages 会重试。若 Pages 需要回退，在 Cloudflare 的 Pages 部署记录中回滚到上一版本；需要恢复数据时使用 D1 Time Travel 或事先导出的备份。

### 已经手动建过表的 D1

如果旧部署已按之前的说明手动执行过 `drizzle/0000_rooms.sql`，`d1_migrations` 不会自动知道这张表已经存在。启用工作流前，只对这样的旧库执行一次基线登记：

```sh
npx wrangler d1 execute DB --remote --command "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL); INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0000_rooms.sql');"
```

全新的 D1 不要执行这段。基线登记后运行一次 `npx wrangler d1 migrations list DB --remote`，应不再列出 `0000_rooms.sql`。

### 本地直传与回退

登录 Cloudflare 后也可以在本机手动构建并上传 Pages：

```sh
npm run build:pages
npx wrangler d1 migrations apply DB --remote
npm run pages:deploy
```

Pages 版使用当前域名生成邀请，只有 `/api/*` 走服务端。更换域名时，原域名的浏览器存档和座位凭据不会自动迁移。服务端的房间数据归对应的 D1 数据库所有。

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
- 独立 Worker 构建由 scripts/compose.cjs 和 scripts/build.sh 生成，产物在 dist/。离线单文件的联机入口由 src/lobby.js 的 publicApp 指定。Pages 构建单独输出到 pages-dist/。
