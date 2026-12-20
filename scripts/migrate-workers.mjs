import { spawnSync } from "node:child_process";

const isCloudflareBuild = process.env.WORKERS_CI === "1";
const branch = process.env.WORKERS_CI_BRANCH;

if (!isCloudflareBuild) {
  console.log("[d1] 非 Cloudflare Workers 构建，跳过远端数据库迁移。");
  process.exit(0);
}

if (branch !== "main") {
  console.error(`[d1] 预览分支 ${branch || "(未知)"} 不应迁移生产 D1。`);
  console.error("[d1] 请在 Worker 的 Settings → Build → Branch control 关闭 Enable Preview Builds。");
  process.exit(1);
}

console.log("[d1] 正在将未执行的迁移应用到远端 D1…");
const wrangler = process.platform === "win32" ? "wrangler.cmd" : "wrangler";
const result = spawnSync(
  wrangler,
  ["d1", "migrations", "apply", "DB", "--remote", "--force"],
  { stdio: "inherit", env: process.env },
);

if (result.error) {
  console.error(`[d1] 无法启动 Wrangler：${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
