// 봇에게 아무 메시지나 보낸 뒤 실행하면 내 채팅 ID를 알려줍니다.
import { env } from "./config.js";

const res = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/getUpdates`);
const data = await res.json();
if (!data.ok) throw new Error(data.description);
const chats = new Map();
for (const u of data.result) {
  const c = (u.message ?? u.channel_post ?? u.my_chat_member)?.chat;
  if (c) chats.set(c.id, c.title ?? [c.first_name, c.last_name].filter(Boolean).join(" "));
}
if (!chats.size) console.log("메시지가 없습니다. 텔레그램에서 봇에게 아무 말이나 보낸 뒤 다시 실행하세요.");
for (const [id, name] of chats) console.log(`TELEGRAM_CHAT_ID=${id}   (${name})`);
