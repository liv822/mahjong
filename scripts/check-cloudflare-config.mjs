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

const databaseId = value("database_id");
const migrationsDir = value("migrations_dir");
const outputDir = value("pages_build_output_dir");
const projectName = value("name");

if (!projectName) errors.push("wrangler.toml 缺少 Pages 项目名称 name");
if (!value("compatibility_date")) errors.push("wrangler.toml 缺少 compatibility_date");
if (value("binding") !== "DB") errors.push('wrangler.toml 的 D1 绑定名应为 "DB"');
if (!value("database_name")) errors.push("wrangler.toml 缺少 database_name");
if (outputDir !== "pages-dist") {
  errors.push("wrangler.toml 的 pages_build_output_dir 应为 pages-dist");
}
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

// Cloudflare Pages 的构建环境会设置 CF_PAGES=1 和 CF_PAGES_BRANCH。
// 只有生产分支可以执行远端迁移；预览构建会主动失败，避免误改生产 D1。
if (process.env.CF_PAGES === "1") {
  if (process.env.CF_PAGES_BRANCH !== "main") {
    errors.push(
      `Cloudflare Pages 预览构建（${process.env.CF_PAGES_BRANCH || "未知分支"}）已禁用；请把 Branch control 的 Preview branch control 设为 None`,
    );
  } else {
    for (const name of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]) {
      if (!process.env[name]?.trim()) {
        errors.push(`Cloudflare Pages 生产环境变量缺少 ${name}`);
      }
    }
  }
}

if (errors.length) {
  console.error("Cloudflare deployment is not configured yet:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Cloudflare config OK: Pages=${projectName}, D1=${databaseId}`);
