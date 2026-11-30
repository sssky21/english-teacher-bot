// YouTube Data API v3 (공식 API) 로 3~5분 영상 후보 찾기
import { env } from "./config.js";
import { NEWS_TOPICS, NEWS_CHANNELS, DRAMA_SHOWS, DRAMA_SCENE_WORDS } from "./topics.js";

const API = "https://www.googleapis.com/youtube/v3";
export const MIN_SEC = 170; // 약 3분
export const MAX_SEC = 340; // 약 5분 40초

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function isoDurationToSec(iso) {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}

async function yt(endpoint, params) {
  const url = new URL(`${API}/${endpoint}`);
  for (const [k, v] of Object.entries({ ...params, key: env("YOUTUBE_API_KEY") })) {
    if (v !== undefined) url.searchParams.set(k, v);
  }
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(`YouTube API ${endpoint} 오류: ${data?.error?.message ?? res.status}`);
  return data;
}

/** 최근 사용한 주제를 피해서 하나 선택 */
export function chooseTopic(type, recentTopics) {
  const pool = type === "news" ? NEWS_TOPICS : DRAMA_SHOWS;
  const fresh = pool.filter((t) => !recentTopics.includes(t));
  return pick(fresh.length ? fresh : pool);
}

/** 후보 영상 목록 (길이 조건 충족, 사용한 영상 제외, 좋은 채널 우선) */
export async function findCandidates(type, topic, usedIds) {
  const q = type === "news" ? `${topic} news` : `${topic} ${pick(DRAMA_SCENE_WORDS)}`;
  const base = {
    part: "snippet",
    type: "video",
    q,
    maxResults: 25,
    videoCaption: "closedCaption", // 사람이 만든 자막이 있는 영상만
    videoEmbeddable: "true",       // 학습 플레이어에 삽입 가능한 영상만
    relevanceLanguage: "en",
    regionCode: "US",
    safeSearch: "moderate",
    publishedAfter: type === "news" ? new Date(Date.now() - 180 * 86400_000).toISOString() : undefined,
  };
  // 3~4분은 short(<4분), 4~5분은 medium(4~20분) 범주라 두 번 검색
  const [s, m] = await Promise.all([
    yt("search", { ...base, videoDuration: "short" }),
    yt("search", { ...base, videoDuration: "medium" }),
  ]);
  const ids = [...new Set([...s.items, ...m.items].map((i) => i.id.videoId))].filter((id) => !usedIds.has(id));
  if (!ids.length) return [];

  const details = await yt("videos", { part: "snippet,contentDetails,status", id: ids.join(",") });
  const list = details.items
    .map((v) => ({
      id: v.id,
      title: v.snippet.title,
      channel: v.snippet.channelTitle,
      publishedAt: v.snippet.publishedAt,
      lang: v.snippet.defaultAudioLanguage ?? v.snippet.defaultLanguage ?? "",
      seconds: isoDurationToSec(v.contentDetails.duration),
      embeddable: v.status?.embeddable !== false,
    }))
    .filter((v) => v.embeddable && v.seconds >= MIN_SEC && v.seconds <= MAX_SEC)
    .filter((v) => !v.lang || v.lang.startsWith("en"))
    .filter((v) => !/#shorts|compilation|reaction|live stream|full episode|music video|official video|lyric|official audio|trailer|\bcover\b|karaoke/i.test(v.title));

  // 뉴스: 신뢰 채널 우선 / 드라마: 제목에 작품명이 들어간 영상 우선 (작품명 없는 영상은 제외)
  const showName = topic.replace(/\s+US$/, "").toLowerCase();
  const trusted = (v) => (type === "news" ? NEWS_CHANNELS.some((c) => v.channel.toLowerCase().includes(c.toLowerCase())) : true);
  if (type === "drama") return list.filter((v) => (v.title + " " + v.channel).toLowerCase().includes(showName));
  return [...list.filter(trusted), ...list.filter((v) => !trusted(v))];
}
