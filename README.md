# 🇺🇸 텔레그램 영어 쉐도잉 선생님 봇

매일 아침 7시에 텔레그램으로 3~5분짜리 영어 영상 수업을 보내 줍니다.
뉴스와 드라마/시트콤/영화를 하루씩 번갈아 보내고, 주제는 매번 바뀝니다.
링크를 누르면 학습 플레이어가 열려서 정해진 순서대로 자동 재생합니다.

| 단계 | 내용 |
|---|---|
| ① 자막 없이 3번 | 전체 흐름 잡기 |
| ② 영어자막 3번 | 안 들리던 단어 확인 |
| ③ 한 문장씩 3번 | 소리·연음·억양 익히기 |
| ④ 쉐도잉 | 문장 재생 후 멈춤 → 따라 말하기 (3번째는 자막 가림) |
| ⑤ 빈칸 암송 | 첫 글자 힌트 + 번역만 보고 먼저 말한 뒤 정답 듣기 |
| ⑥ 통째로 따라 말하기 | 자막 없이 영상과 동시에 처음부터 끝까지 |

그 외 기능:
- **표현 정리 탭**: 비속어/욕설, 관용구, 비유, 구동사, 구어체, 문화 배경, 뉴스 표현, 말장난을 정리합니다. 원문 문장을 바로 들을 수 있습니다.
- **발음 팁 탭**: 쉐도잉용 연음·축약 정리 (예: want to → wanna)
- **복습 알림**: 1일·3일·7일 전 수업 링크를 함께 보냅니다(간격 반복). 복습 링크는 ⑤·⑥단계만 진행합니다.
- **녹음**: "🎙 따라 말할 때 녹음"을 켜면 ④쉐도잉 3번째, ⑤암송, ⑥통째로 단계에서 내 목소리를 녹음해 원어민 소리와 바로 비교해 줍니다. 🎙 버튼으로 지금 문장만 녹음할 수도 있습니다. 녹음은 휴대폰 안에만 저장되고, "내 녹음" 탭에서 다시 듣거나 파일로 저장할 수 있습니다.
- 휴대폰에서 재생이 막히면 "영상의 ▶를 한 번 눌러 주세요"라고 안내합니다. 처음 한 번만 누르면 이후는 자동으로 진행됩니다.
- 속도 조절(0.75/0.9/1), 한국어 번역 켜고 끄기, 따라 말하기 시간 조절, 진행 상황 자동 저장

## 구조

```
[내 PC] npm run generate  (작업 스케줄러가 자동 실행)
   ├─ YouTube Data API 로 3~5분, 사람이 만든 영어 자막이 있는 영상 검색
   ├─ 영어 자막 수집 (유튜브가 클라우드 IP를 막기 때문에 PC에서 실행)
   ├─ Claude Code(`claude -p`, Pro 구독)가 문장 분리 + 번역 + 어려운 표현 정리
   └─ docs/lessons/날짜.json 으로 7일치 저장 → git push
[GitHub Actions] 매일 07:00 KST → 오늘 수업을 텔레그램으로 발송
[GitHub Pages]   docs/index.html = 학습 플레이어
```

7일치를 미리 만들어 두기 때문에, PC는 일주일에 한 번만 켜져 있으면 됩니다.

## 설치 (처음 한 번)

### 1. 필요한 것
1. **텔레그램 봇 토큰**: 텔레그램에서 `@BotFather` 를 찾아 `/newbot` 을 입력하고 안내에 따라 봇을 만듭니다.
2. **YouTube Data API 키**: [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 만들고 "YouTube Data API v3"를 사용 설정한 뒤, 사용자 인증 정보 > API 키를 발급받습니다. 무료입니다(하루 10,000 유닛).
3. **Claude Code** (이 PC에 설치되어 있고 Pro 구독으로 로그인된 상태): 자막 분석에 사용합니다. API 키는 필요 없습니다.
4. **GitHub 계정**

### 2. PC 설정
```powershell
cd "이 폴더"
npm install
copy .env.example .env      # 메모장으로 .env 를 열어 키를 채웁니다
```
텔레그램에서 방금 만든 봇에게 아무 메시지나 보낸 뒤 아래를 실행합니다.
```powershell
npm run chatid              # 출력된 TELEGRAM_CHAT_ID 를 .env 에 붙여넣기
```

### 3. GitHub 저장소 + Pages
1. GitHub에서 새 저장소를 만듭니다 (예: `english-teacher-bot`). Pages를 무료로 쓰려면 **Public**이어야 합니다.
2. 이 폴더를 저장소에 올립니다.
   ```powershell
   git init
   git add .
   git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/아이디/english-teacher-bot.git
   git push -u origin main
   ```
3. 저장소 **Settings → Pages**: Source = `Deploy from a branch`, Branch = `main`, 폴더 = `/docs`
   → 주소(`https://아이디.github.io/english-teacher-bot`)를 `.env` 의 `PAGES_URL` 에 넣습니다.
4. **Settings → Secrets and variables → Actions**
   - Secrets 탭: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
   - Variables 탭: `PAGES_URL`

### 4. 첫 수업 만들기 + 테스트 발송
```powershell
npm run generate            # 7일치 생성 후 자동 push
npm run send                # 오늘 수업을 지금 바로 텔레그램으로 보내기 (테스트)
```

### 5. 자동 실행 등록
```powershell
powershell -ExecutionPolicy Bypass -File .\setup-scheduler.ps1
```
등록하면 로그인할 때와 매일 12:30에 비어 있는 날짜의 수업을 채웁니다. 실행 기록은 `generate.log` 에 남습니다.

## 자주 쓰는 명령
| 명령 | 설명 |
|---|---|
| `npm run generate` | 비어 있는 날짜의 수업 생성 |
| `npm run generate -- 2026-12-03` | 특정 날짜 수업 다시 만들기 (영상이 마음에 안 들 때) |
| `npm run send` | 오늘 수업 즉시 발송 |
| `npm run test-transcript -- <영상ID>` | 자막 수집 테스트 |

주제를 바꾸고 싶으면 `src/topics.js` 의 목록을 수정하세요.

## 비용
- YouTube API, GitHub Actions/Pages, 텔레그램: 무료
- Claude: 이 PC의 Claude Code(Pro 구독)로 처리하므로 추가 요금이 없습니다. 하루 1개 분석이라 구독 사용량도 조금만 씁니다. 사용량을 더 아끼려면 `.env` 에서 `CLAUDE_MODEL=sonnet` 으로 바꾸세요.
- 주의: `ANTHROPIC_API_KEY` 환경변수가 설정되어 있으면 Claude Code가 API 요금으로 결제합니다. 그래서 이 프로그램은 실행할 때 그 값을 자동으로 지웁니다.

## 참고
- 이 폴더는 Dropbox 안에 있습니다. `node_modules` 폴더는 동기화되지 않게 Dropbox에서 "무시"로 설정하는 것을 권장합니다.
- 영상은 유튜브 원본을 삽입해서 재생하며 다운로드하지 않습니다. 영상 소유자가 삽입을 막으면 해당 영상은 자동으로 건너뜁니다.
- GitHub Actions 예약 실행은 1~2시간 늦거나 빠지는 날이 있어서, 06:40~09:40 KST 사이에 여러 번 예약해 두고 하루 한 번만 보냅니다(이미 보냈으면 건너뜀).
