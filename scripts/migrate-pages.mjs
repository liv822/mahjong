import { spawnSync } from "node:child_process";

const isCloudflareBuild = process.env.CF_PAGES === "1";
const branch = process.env.CF_PAGES_BRANCH;

if (!isCloudflareBuild) {
  console.log("[d1] 非 Cloudflare Pages 构建，跳过远端数据库迁移。");
  process.exit(0);
}

if (branch !== "main") {
  console.error(`[d1] 预览分支 ${branch || "(未知)"} 不应迁移生产 D1。`);
  console.error("[d1] 请在 Pages 项目设置中将 Preview branch control 设为 None。");
  process.exit(1);
}

const missing = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"].filter(
  (name) => !process.env[name]?.trim(),
);
if (missing.length) {
  console.error(`[d1] 缺少 Cloudflare Pages 生产环境变量：${missing.join(", ")}`);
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
