import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const configPath = resolve(projectRoot, "wrangler.toml");
const config = await readFile(configPath, "utf8");
const errors = [];

const value = (key) => {
  const match = config.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, "m"));
  return match?.[1];
};

const main = value("main");
const databaseId = value("database_id");
const migrationsDir = value("migrations_dir");
const assetsDirectory = value("directory");
const projectName = value("name");
const assetsSection = config.slice(config.indexOf("[assets]"));
const runWorkerFirst = assetsSection.match(/^\s*run_worker_first\s*=\s*\[([^\]]*)\]/m)?.[1] || "";

if (!projectName) errors.push("wrangler.toml 缺少 Worker 名称 name");
if (!value("compatibility_date")) errors.push("wrangler.toml 缺少 compatibility_date");
if (!main) errors.push("wrangler.toml 缺少 Worker 入口 main");
if (main && main !== "worker-dist/_worker.js") {
  errors.push('wrangler.toml 的 main 应为 "worker-dist/_worker.js"');
}
if (config.includes("pages_build_output_dir")) {
  errors.push("wrangler.toml 不能再包含 Pages 专用的 pages_build_output_dir");
}
if (!config.includes("[assets]")) errors.push("wrangler.toml 缺少 [assets] 配置");
if (assetsDirectory !== "worker-dist") {
  errors.push('wrangler.toml 的 [assets] directory 应为 "worker-dist"');
}
if (!runWorkerFirst.includes('"/api/*"')) {
  errors.push('wrangler.toml 的 [assets] run_worker_first 应包含 "/api/*"');
}
if (!/^\s*binding\s*=\s*"DB"/m.test(config)) {
  errors.push('wrangler.toml 的 D1 绑定名应为 "DB"');
}
if (!value("database_name")) errors.push("wrangler.toml 缺少 database_name");
if (!databaseId) {
  errors.push("wrangler.toml 缺少 D1 绑定 DB 的 database_id");
} else if (
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(databaseId) ||
  databaseId === "00000000-0000-0000-0000-000000000000"
) {
  errors.push("请把 wrangler.toml 的 database_id 替换为真实 D1 数据库 UUID");
}
if (!migrationsDir) {
  errors.push("wrangler.toml 缺少 migrations_dir");
} else {
  const migrationsPath = resolve(projectRoot, migrationsDir);
  const files = existsSync(migrationsPath)
    ? (await readdir(migrationsPath)).filter((name) => name.endsWith(".sql"))
    : [];
  if (!files.length) errors.push(`迁移目录 ${migrationsDir} 中没有 .sql 文件`);
}

// Workers Builds 的构建环境会设置 WORKERS_CI=1 和 WORKERS_CI_BRANCH。
// 当前只有生产 D1，因此拒绝预览分支构建，避免误改生产数据库。
if (process.env.WORKERS_CI === "1") {
  if (process.env.WORKERS_CI_BRANCH !== "main") {
    errors.push(
      `Cloudflare Workers 预览构建（${process.env.WORKERS_CI_BRANCH || "未知分支"}）已禁用；请在 Branch control 关闭 Enable Preview Builds`,
    );
  }
}

if (errors.length) {
  console.error("Cloudflare Workers build is not configured correctly:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Cloudflare Workers config OK: Worker=${projectName}, D1=${databaseId}`);
