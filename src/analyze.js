// Claude 로 자막을 문장 단위로 정리 + 한국어 번역 + 어려운 표현 정리
import { spawn } from "node:child_process";
import { env } from "./config.js";

const CATEGORIES = [
  "slang",        // 비속어/은어
  "profanity",    // 욕설
  "idiom",        // 관용구
  "metaphor",     // 은유·비유
  "phrasal_verb", // 구동사
  "colloquial",   // 구어체 축약·생략
  "cultural",     // 미국 문화/시사 배경지식이 필요한 표현
  "news_jargon",  // 뉴스 특유 표현
  "wordplay",     // 말장난·농담
];

const str = { type: "string" };
const int = { type: "integer" };
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

const SCHEMA = obj({
  suitable: { type: "boolean" },
  unsuitable_reason: str,
  title_ko: str,
  summary_ko: str,
  level: { type: "string", enum: ["A2", "B1", "B2", "C1", "C2"] },
  sentences: {
    type: "array",
    items: obj({ seg_from: int, seg_to: int, speaker: str, en: str, ko: str }),
  },
  expressions: {
    type: "array",
    items: obj({
      phrase: str,
      category: { type: "string", enum: CATEGORIES },
      meaning_ko: str,
      explanation_ko: str,
      example_en: str,
      example_ko: str,
      sentence_no: int,
    }),
  },
  pronunciation_tips: {
    type: "array",
    items: obj({ phrase: str, sounds_like: str, tip_ko: str }),
  },
});

const SYSTEM = `당신은 한국인 성인 학습자를 가르치는 원어민 수준의 영어 선생님입니다.
학습자는 매일 3~5분짜리 미국 뉴스나 드라마 영상 하나를 반복 청취와 쉐도잉으로 통째로 외웁니다.
주어진 유튜브 자막 구간(번호, 시작 초, 텍스트)으로 학습 자료를 만드세요.

규칙:
- sentences: 자막 구간을 자연스러운 "한 문장" 단위로 묶습니다. seg_from~seg_to 는 그 문장을 덮는 구간 번호(포함)이며, 문장들이 순서대로 모든 대사 구간을 빠짐없이 덮어야 합니다.
  * 한 문장이 너무 길면(약 25단어 이상) 쉐도잉하기 좋게 의미 단위로 나눕니다. 단, 한 자막 구간을 두 문장에 나눠 넣을 수는 없습니다.
  * en: 철자·구두점을 바로잡은 깔끔한 영어 문장. [Music], >> 같은 표시는 제거하되 실제 들리는 말은 바꾸지 마세요.
  * ko: 자연스러운 한국어 번역(직역보다 의미 전달 우선).
  * speaker: 화자를 알 수 있으면 이름/역할(예: "Anchor", "Michael"), 모르면 빈 문자열.
- expressions: 외국인이 자막을 봐도 이해하기 어려운 것만 골라 정리합니다. 비속어·욕설·은어, 관용구, 은유/비유, 구동사, 구어체 축약(gonna, y'know 등), 미국 문화·시사 배경, 뉴스 특유 표현, 말장난. 쉬운 단어 뜻풀이는 넣지 마세요. 보통 6~15개. sentence_no 는 sentences 의 0부터 시작하는 번호. 욕설은 순화하지 말고 정확한 뉘앙스와 "실제로 써도 되는지"를 explanation_ko 에 알려주세요.
- pronunciation_tips: 쉐도잉에 도움이 되는 연음·축약·약화 3~6개 (예: phrase "want to", sounds_like "wanna").
- level: 전체 난이도(CEFR).
- suitable: 음악만 있거나 대사가 거의 없거나, 자막이 영상과 심하게 어긋나거나, 학습용으로 부적절(선정적 등)하면 false 와 이유를 쓰세요. 그 경우 나머지 필드는 비워도 됩니다.
모든 설명은 한국어로 씁니다.`;

/**
 * 이 PC에 설치된 Claude Code 를 `claude -p` 로 실행합니다.
 * Pro/Max 구독 로그인으로 처리되므로 API 요금이 따로 나가지 않습니다(구독 사용량에서 차감).
 */
function runClaudeCode(prompt) {
  const childEnv = { ...process.env };
  // API 키가 환경에 있으면 Claude Code 가 API 요금으로 결제하므로 제거
  delete childEnv.ANTHROPIC_API_KEY;
  delete childEnv.ANTHROPIC_AUTH_TOKEN;

  const args = [
    "-p",
    "--output-format", "json",
    "--json-schema", JSON.stringify(SCHEMA),
    "--system-prompt", SYSTEM,
    "--tools", "",                 // 파일·명령 도구 없이 텍스트 분석만
    "--model", env("CLAUDE_MODEL", { fallback: "opus" }),
  ];

  return new Promise((resolve, reject) => {
    const p = spawn(env("CLAUDE_BIN", { fallback: "claude" }), args, { env: childEnv, windowsHide: true });
    let out = "", err = "";
    const timer = setTimeout(() => { p.kill(); reject(new Error("Claude Code 응답 시간 초과(10분)")); }, 600_000);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(timer); reject(new Error(`claude 실행 실패 (Claude Code가 설치·로그인되어 있나요?): ${e.message}`)); });
    p.on("close", (code) => {
      clearTimeout(timer);
      let data;
      try { data = JSON.parse(out); } catch {
        return reject(new Error(`Claude Code 출력 해석 실패 (exit ${code}): ${(err || out).slice(0, 500)}`));
      }
      if (data.is_error || data.subtype !== "success") {
        return reject(new Error(`Claude Code 오류: ${data.result ?? data.subtype ?? err}`.slice(0, 500)));
      }
      if (data.structured_output) return resolve(data.structured_output);
      try { resolve(JSON.parse(data.result)); } catch { reject(new Error("Claude Code가 JSON 형식으로 답하지 않았습니다")); }
    });
    p.stdin.end(prompt);
  });
}

/**
 * @param {{title:string, channel:string, type:string}} meta
 * @param {{start:number,dur:number,text:string}[]} segments
 */
export async function analyze(meta, segments) {
  const lines = segments.map((s, i) => `[${i}] (${s.start.toFixed(1)}s) ${s.text}`).join("\n");
  const user = `영상 종류: ${meta.type === "news" ? "뉴스" : "드라마/시트콤/영화"}
제목: ${meta.title}
채널: ${meta.channel}

자막 구간:
${lines}`;

  const result = await runClaudeCode(user);
  if (!result.suitable) return result;

  // 자막 구간 번호 -> 실제 재생 시간(초)
  const n = segments.length;
  result.sentences = result.sentences
    .filter((s) => s.seg_from >= 0 && s.seg_to < n && s.seg_from <= s.seg_to)
    .map((s) => {
      const first = segments[s.seg_from];
      const last = segments[s.seg_to];
      const next = segments[s.seg_to + 1];
      let end = last.start + last.dur;
      if (next) end = Math.min(end, next.start);
      return {
        start: +Math.max(0, first.start - 0.15).toFixed(2),
        end: +(end + 0.25).toFixed(2),
        speaker: s.speaker,
        en: s.en,
        ko: s.ko,
      };
    });
  return result;
}
