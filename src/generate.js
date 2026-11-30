// 내 PC에서 실행: 앞으로 N일치 수업을 미리 만들어 docs/lessons 에 저장하고 GitHub에 올립니다.
//   npm run generate            -> 비어 있는 날짜만 채움
//   npm run generate -- 2026-12-03   -> 특정 날짜 수업을 다시 만듦
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { env, kstDate, lessonTypeFor, readIndex, writeIndex, LESSON_DIR, ROOT } from "./config.js";
import { chooseTopic, findCandidates } from "./youtube.js";
import { fetchTranscript } from "./transcript.js";
import { analyze } from "./analyze.js";

const MAX_TRIES_PER_DAY = 8;

async function buildLesson(date, index) {
  const type = lessonTypeFor(date);
  const usedIds = new Set(index.lessons.map((l) => l.videoId));
  const recentTopics = index.lessons.filter((l) => l.type === type).slice(-10).map((l) => l.topic);

  let tries = 0;
  for (let round = 0; round < 3 && tries < MAX_TRIES_PER_DAY; round++) {
    const topic = chooseTopic(type, recentTopics);
    recentTopics.push(topic);
    console.log(`  · 주제 "${topic}" 검색 중...`);
    const candidates = await findCandidates(type, topic, usedIds);
    for (const v of candidates) {
      if (tries++ >= MAX_TRIES_PER_DAY) break;
      console.log(`    - 후보: ${v.title} (${v.channel}, ${v.seconds}s)`);
      let segments;
      try {
        segments = await fetchTranscript(v.id);
      } catch (e) {
        console.log(`      자막 실패: ${e.message}`);
        continue;
      }
      const words = segments.reduce((n, s) => n + s.text.split(/\s+/).length, 0);
      if (words < 200) { console.log(`      대사가 너무 적음 (${words}단어)`); continue; }

      console.log(`      자막 ${segments.length}구간 / ${words}단어 → Claude 분석 중...`);
      const a = await analyze({ ...v, type }, segments);
      if (!a.suitable) { console.log(`      부적합: ${a.unsuitable_reason}`); continue; }

      return {
        date, type, topic,
        videoId: v.id,
        title: v.title,
        channel: v.channel,
        seconds: v.seconds,
        title_ko: a.title_ko,
        summary_ko: a.summary_ko,
        level: a.level,
        wordCount: words,
        sentences: a.sentences,
        expressions: a.expressions,
        pronunciation_tips: a.pronunciation_tips,
        createdAt: new Date().toISOString(),
      };
    }
  }
  throw new Error(`${date}: 적합한 영상을 찾지 못했습니다`);
}

function gitPush(dates) {
  if (env("GIT_AUTO_PUSH", { fallback: "1" }) !== "1") return;
  if (!fs.existsSync(path.join(ROOT, ".git"))) { console.log("(git 저장소가 아니어서 push 생략)"); return; }
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, stdio: "inherit" });
  try {
    git("pull", "--rebase", "--autostash");
    git("add", "docs/lessons");
    git("commit", "-m", `lessons: ${dates.join(", ")}`);
    git("push");
    console.log("✓ GitHub에 업로드 완료");
  } catch (e) {
    console.error("git push 실패:", e.message);
  }
}

async function main() {
  fs.mkdirSync(LESSON_DIR, { recursive: true });
  const index = readIndex();
  const forced = process.argv.slice(2).filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
  const daysAhead = +env("DAYS_AHEAD", { fallback: "7" });

  const targets = forced.length
    ? forced
    : Array.from({ length: daysAhead }, (_, i) => kstDate(i)).filter((d) => !fs.existsSync(path.join(LESSON_DIR, `${d}.json`)));

  if (!targets.length) { console.log(`앞으로 ${daysAhead}일치 수업이 이미 준비되어 있습니다.`); return; }

  const done = [];
  for (const date of targets) {
    console.log(`\n[${date}] ${lessonTypeFor(date) === "news" ? "뉴스" : "드라마/영화"} 수업 만들기`);
    try {
      const lesson = await buildLesson(date, index);
      fs.writeFileSync(path.join(LESSON_DIR, `${date}.json`), JSON.stringify(lesson, null, 2) + "\n");
      index.lessons = index.lessons.filter((l) => l.date !== date);
      index.lessons.push({
        date, type: lesson.type, topic: lesson.topic, videoId: lesson.videoId,
        title: lesson.title, title_ko: lesson.title_ko, level: lesson.level,
      });
      writeIndex(index);
      done.push(date);
      console.log(`  ✓ 완료: ${lesson.title} (${lesson.sentences.length}문장, 표현 ${lesson.expressions.length}개)`);
    } catch (e) {
      console.error(`  ✗ ${e.message}`);
    }
  }
  if (done.length) gitPush(done);
}

main().catch((e) => { console.error(e); process.exit(1); });
