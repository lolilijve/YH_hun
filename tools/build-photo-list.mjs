#!/usr/bin/env node
/**
 * 扫描 photos/ 文件夹，生成 screen.html 读取的照片清单 photos/photos.json。
 * 用法：在项目根目录运行 `node tools/build-photo-list.mjs`。
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const photosDir = join(projectRoot, "photos");
const outputFile = join(photosDir, "photos.json");
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);

function collectImages(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  const images = [];
  for (const entry of entries) {
    // 忽略隐藏文件和隐藏目录，以及脚本自己生成的清单。
    if (entry.name.startsWith(".")) continue;

    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      images.push(...collectImages(fullPath));
      continue;
    }
    if (!entry.isFile()) continue;
    if (!IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
    images.push(fullPath);
  }
  return images;
}

mkdirSync(photosDir, { recursive: true });

const photos = collectImages(photosDir)
  .map((file) => relative(photosDir, file).split(sep).join("/"))
  .sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true, sensitivity: "base" }));

writeFileSync(outputFile, `${JSON.stringify({ photos }, null, 2)}\n`, "utf8");

console.log(`已写入 photos/photos.json：共 ${photos.length} 张照片。`);
if (photos.length === 0) {
  console.log("还没有找到照片。把 jpg/jpeg/png/webp/avif 放进 photos/ 后，再运行一次这个脚本。");
} else {
  console.log("顺序（自然排序）：");
  photos.forEach((photo, index) => console.log(`  ${String(index + 1).padStart(2, "0")}  ${photo}`));
}
