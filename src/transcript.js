// 영어 자막 가져오기
//  1순위: npm 패키지 `youtube-transcript`
//  2순위: yt-dlp 가 설치되어 있으면 yt-dlp 로 자막 파일 받기
// 유튜브는 클라우드 서버 IP의 자막 요청을 자주 막기 때문에, 이 단계는 내 PC에서 실행합니다.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const run = promisify(execFile);

function decode(s) {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

async function viaLibrary(videoId) {
  const { YoutubeTranscript } = await import("youtube-transcript");
  const items = await YoutubeTranscript.fetchTranscript(videoId, { lang: "en" });
  if (!items?.length) throw new Error("empty");
  // 버전에 따라 초/밀리초 단위가 달라서 보정
  const maxOffset = Math.max(...items.map((i) => i.offset));
  const k = maxOffset > 2000 ? 1 / 1000 : 1;
  return items.map((i) => ({ start: i.offset * k, dur: i.duration * k, text: decode(i.text) })).filter((s) => s.text);
}

async function viaYtDlp(videoId) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ytsub-"));
  try {
    await run("yt-dlp", [
      "--skip-download", "--write-subs", "--write-auto-subs",
      "--sub-langs", "en.*,en", "--sub-format", "json3",
      "-o", path.join(dir, "%(id)s.%(ext)s"),
      `https://www.youtube.com/watch?v=${videoId}`,
    ], { timeout: 120_000 });
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json3"));
    // 사람이 만든 자막(en.json3 / en-US.json3) 우선
    files.sort((a, b) => a.length - b.length);
    if (!files.length) throw new Error("no subtitle file");
    const data = JSON.parse(fs.readFileSync(path.join(dir, files[0]), "utf8"));
    return (data.events ?? [])
      .filter((e) => e.segs)
      .map((e) => ({ start: e.tStartMs / 1000, dur: (e.dDurationMs ?? 2000) / 1000, text: decode(e.segs.map((s) => s.utf8).join("")) }))
      .filter((s) => s.text);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** returns [{start, dur, text}] (초 단위) */
export async function fetchTranscript(videoId) {
  const errors = [];
  for (const fn of [viaLibrary, viaYtDlp]) {
    try {
      const segs = await fn(videoId);
      if (segs.length >= 10) return segs;
      errors.push(`${fn.name}: too short`);
    } catch (e) {
      errors.push(`${fn.name}: ${e.message}`);
    }
  }
  throw new Error(`자막을 가져오지 못했습니다 (${errors.join(" / ")})`);
}

// 단독 테스트: npm run test-transcript -- <videoId>
if (process.argv[1]?.endsWith("transcript.js")) {
  const id = process.argv[2];
  if (!id) {
    console.log("사용법: npm run test-transcript -- <유튜브 영상 ID>");
  } else {
    const segs = await fetchTranscript(id);
    console.log(`${segs.length}개 구간`);
    console.log(segs.slice(0, 8));
  }
}
