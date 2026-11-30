import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LESSON_DIR = path.join(ROOT, "docs", "lessons");
export const INDEX_FILE = path.join(LESSON_DIR, "index.json");

const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

export function env(name, { required = true, fallback } = {}) {
  const v = process.env[name]?.trim();
  if (!v && required && fallback === undefined) {
    throw new Error(`환경변수 ${name} 이(가) 비어 있습니다. .env 파일(또는 GitHub Secrets)을 확인하세요.`);
  }
  return v || fallback;
}

/** 한국시간 기준 YYYY-MM-DD (offsetDays 만큼 이동) */
export function kstDate(offsetDays = 0) {
  const d = new Date(Date.now() + 9 * 3600_000 + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}

/** 날짜별로 뉴스/드라마 번갈아: 짝수일=뉴스, 홀수일=드라마 */
export function lessonTypeFor(dateStr) {
  const dayNo = Math.floor(Date.parse(dateStr + "T00:00:00Z") / 86400_000);
  return dayNo % 2 === 0 ? "news" : "drama";
}

export function readIndex() {
  if (!fs.existsSync(INDEX_FILE)) return { lessons: [] };
  return JSON.parse(fs.readFileSync(INDEX_FILE, "utf8"));
}

export function writeIndex(index) {
  index.lessons.sort((a, b) => a.date.localeCompare(b.date));
  fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + "\n");
}
