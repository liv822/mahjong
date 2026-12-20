import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputDir = resolve(projectRoot, "worker-dist");
const read = (name) => readFile(resolve(outputDir, name), "utf8");

const [html, headers, worker, assetsIgnore] = await Promise.all([
  read("index.html"),
  read("_headers"),
  read("_worker.js"),
  read(".assetsignore"),
]);

assert.ok(html.includes("红中麻将"), "index.html 缺少页面内容");
assert.match(headers, /Referrer-Policy: no-referrer/i);
assert.match(headers, /X-Content-Type-Options: nosniff/i);
assert.match(headers, /Permissions-Policy: microphone=\(self\), camera=\(\)/i);
assert.match(assetsIgnore, /^_worker\.js$/m, ".assetsignore 必须排除 Worker 入口文件");
assert.match(
  worker,
  /if\s*\(\s*!env\.DB\s*\)/,
  "_worker.js 应保留 D1 DB 绑定缺失时的友好报错",
);

// A data URL forces ESM parsing without executing the Worker's fetch handler.
const moduleUrl = `data:text/javascript;base64,${Buffer.from(worker).toString("base64")}`;
const workerModule = await import(moduleUrl);
assert.equal(typeof workerModule.default?.fetch, "function");

const media = await readdir(resolve(outputDir, "media"));
assert.ok(media.length > 0, "worker-dist/media 不能为空");
for (const name of media) {
  assert.ok(html.includes(`/media/${name}`), `index.html 引用了未知媒体文件 ${name}`);
}

console.log("Workers static asset bundle is valid: files, headers and ESM Worker");
