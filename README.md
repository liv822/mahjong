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
node scripts/compose.cjs index.html
bash scripts/build.sh
node scripts/validate-artifact.mjs
node local.mjs
```

打开 http://127.0.0.1:5196/ 。本地数据库运行在内存里，关闭进程后测试房间消失。要模拟好友入座，可以在另一个浏览器配置中打开同一份邀请。直接打开 index.html 可离线玩单机版，联机入口指向线上游戏。

## 部署到 Cloudflare Pages

1. 在 Cloudflare 新建一个 D1 数据库。首次部署时，在空数据库中执行 [建表脚本](drizzle/0000_rooms.sql)。
2. 在 Pages 中连接此仓库，选择 `main` 分支，构建命令填 `node scripts/pages.cjs`，输出目录填 `pages-dist`，无需选择框架。
3. 在 Pages 项目的「设置 → 绑定」中添加 D1 数据库，变量名填 `DB`。保存绑定后重新部署。
4. 在 HTTPS 域名的 `/#friends` 页面创建房间，用另一台设备打开该房间的邀请确认能入座。

也可在本地运行 `node scripts/pages.cjs`，将 `pages-dist/` 目录里的内容直接上传到 Pages。压缩包根目录应包含 `index.html`、`media/`、`_worker.js`、`_routes.json` 和 `_headers`。建表 SQL 单独在 D1 执行。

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
