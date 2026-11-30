// GitHub Actions 에서 매일 07:00(KST) 실행: 오늘 수업을 텔레그램으로 보냅니다. (외부 패키지 불필요)
import fs from "node:fs";
import path from "node:path";
import { env, kstDate, LESSON_DIR } from "./config.js";

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const CAT_KO = {
  slang: "은어", profanity: "욕설", idiom: "관용구", metaphor: "비유", phrasal_verb: "구동사",
  colloquial: "구어체", cultural: "문화배경", news_jargon: "뉴스표현", wordplay: "말장난",
};

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: env("TELEGRAM_CHAT_ID"), ...body }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`Telegram ${method} 실패: ${data.description}`);
  return data;
}

function load(date) {
  const f = path.join(LESSON_DIR, `${date}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
}

async function main() {
  const date = process.argv[2] ?? kstDate(0);
  const pages = env("PAGES_URL").replace(/\/$/, "");
  const lesson = load(date);

  if (!lesson) {
    await tg("sendMessage", {
      text: `⚠️ ${date} 수업이 아직 준비되지 않았어요.\nPC에서 <code>npm run generate</code> 를 실행해 주세요.`,
      parse_mode: "HTML",
    });
    return;
  }

  const mm = Math.floor(lesson.seconds / 60), ss = String(lesson.seconds % 60).padStart(2, "0");
  const head = lesson.type === "news" ? "📰 오늘은 <b>뉴스</b>" : "🎬 오늘은 <b>드라마/영화</b>";
  const exprs = lesson.expressions.slice(0, 6)
    .map((e) => `• <b>${esc(e.phrase)}</b> <i>[${CAT_KO[e.category] ?? e.category}]</i> — ${esc(e.meaning_ko)}`)
    .join("\n");

  // 간격 복습: 1일, 3일, 7일 전 수업
  const reviews = [1, 3, 7]
    .map((d) => ({ d, l: load(kstDate(-d)) }))
    .filter((r) => r.l)
    .map((r) => `• ${r.d}일 전: <a href="${pages}/?d=${r.l.date}&amp;mode=review">${esc(r.l.title_ko)}</a>`);

  const text = [
    `☀️ <b>Good morning!</b> ${date}`,
    `${head} · ${mm}:${ss} · 난이도 ${lesson.level} · ${lesson.sentences.length}문장`,
    ``,
    `<b>${esc(lesson.title_ko)}</b>`,
    `<i>${esc(lesson.title)}</i> — ${esc(lesson.channel)}`,
    ``,
    esc(lesson.summary_ko),
    ``,
    `<b>오늘의 학습 순서</b> (플레이어가 자동 진행)`,
    `① 자막 없이 3번 → ② 영어자막 3번 → ③ 한 문장씩 3번`,
    `④ 쉐도잉(듣고 따라 말하기) → ⑤ 빈칸 암송 → ⑥ 자막 없이 통째로 따라 말하기`,
    ``,
    `<b>미리 보는 어려운 표현</b>`,
    exprs,
    ...(reviews.length ? [``, `<b>🔁 복습</b> (외운 걸 잊지 않도록 1분씩)`, ...reviews] : []),
  ].join("\n");

  await tg("sendMessage", {
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: {
      inline_keyboard: [
        [{ text: "▶️ 오늘의 학습 시작", url: `${pages}/?d=${date}` }],
        [{ text: "📺 유튜브에서 보기", url: `https://www.youtube.com/watch?v=${lesson.videoId}` }],
      ],
    },
  });
  console.log(`✓ ${date} 수업 발송 완료`);
}

main().catch((e) => { console.error(e); process.exit(1); });
