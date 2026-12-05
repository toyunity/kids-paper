# 주간 신문 만들기 (예약 작업 프롬프트)

매주 토요일 아침에 이 저장소에서 실행된다. 다음 주 월~금 아이 신문 5개를 만들고, 검사를 통과한 것만 올린다.
사람이 보기 전에 바로 아이들에게 나가므로, 아래 규칙과 검사는 하나도 건너뛰지 않는다.
앱 코드(`site/js/`, `site/*.html`, `site/*.css`, `relay/`, `test/`)는 고치지 않는다. 바꾸는 파일은 `site/content/`와 `tools/topics.json`뿐이다.

## 1. 날짜 정하기
- 한국 시간 기준 오늘 다음에 오는 월요일부터 금요일까지 5일이다.
  `node -e "const d=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Seoul'}));d.setDate(d.getDate()+((8-d.getDay())%7||7));for(let i=0;i<5;i++){const x=new Date(d);x.setDate(d.getDate()+i);console.log(x.toLocaleDateString('sv'))}"`
- `site/content/issues/<날짜>.json`이 이미 있으면 그 날은 건너뛴다.
- 요일별 분야: 월 `뉴스`, 화 `속담`, 수 `과학`, 목 `뉴스`, 금 `마음돌봄`.

## 2. 월·목: 뉴스
- 최근 14일 안의 한국어 기사에서 초등학생에게 맞는 소식을 고른다. 분야: 과학 발견, 동물, 우주, 환경, 기술, 문화, 스포츠.
- 빼는 주제: 범죄, 사람이 다치거나 죽은 사고·재난, 전쟁, 정치·선거, 어른용 주제, 연예 소문, 사회 갈등.
- `site/content/index.json`의 최근 신문 제목들과 겹치지 않게 한다(파일을 열어 제목을 확인).
- 기사 본문을 실제로 읽고, 그 글에 있는 사실만 쓴다. 기사 주소를 `sources`에 넣는다(https 1개 이상).
- 같은 소식을 다룬 방송사 유튜브 영상을 찾는다. `node tools/check-embed.mjs <영상 주소>`가 `ok`를 출력할 때만 `video`에 넣고, 아니면 `null`로 둔다.

## 3. 화·수·금: 주제 목록
- `tools/topics.json`에서 그 분야(`속담`, `과학`, `마음돌봄`)의 `used`가 `null`인 첫 주제를 쓰고, `used`에 그 날짜를 적는다.
- `sources`는 빈 배열이어도 된다. `video`는 `null`.

## 4. 파일 형식
`site/content/issues/<날짜>.json`. 완성된 예시는 `test/fixtures/issue-ok.json`(속담 "티끌 모아 태산")이다. 형식이 헷갈리면 이 파일을 연다.

```
{ "date": "YYYY-MM-DD", "section": "뉴스|속담|과학|마음돌봄", "title": "...", "emoji": "한 글자 이모지",
  "video": "https://www.youtube.com/watch?v=..." 또는 null,
  "word": { "term": "오늘의 단어", "meaning": "뜻", "example": "3학년용 예문", "exampleEasy": "1학년·유아용 쉬운 예문" },
  "levels": { "grade3": {...}, "grade1": {...}, "preschool": {...} },   // 각각 { body, quiz, activities }
  "parentTalk": ["부모가 아이에게 물어볼 질문 1~2개"], "sources": ["https://..."] }
```

수준별 규칙 (검사기가 그대로 확인한다):
| 수준 | 본문 | 퀴즈 | 활동 |
|---|---|---|---|
| `grade3` (3학년) | 600~800자(공백 포함), 문단은 `\n`으로 나눔 | 정확히 3개, `ox`·`choice` | 정확히 2개 |
| `grade1` (1학년) | 3~5문장 | 정확히 2개, `ox`·`choice` | 1개 |
| `preschool` (유아) | 2~3문장 | 1~2개, 모두 `pick`(이모지 보기) | 1개, `draw`·`pick`·`write`(말로 대답) 중 하나 |

- 퀴즈: `{"type":"ox","q","answer":true|false,"evidence"}`, `{"type":"choice","q","options":[…],"answer":번호(0부터),"evidence"}`, `{"type":"pick","q","options":["🐻","🐰"],"answer":번호}`.
  `evidence`는 그 수준 본문에 **글자 그대로 있는** 구절을 복사한다(바꿔 쓰면 검사에서 떨어진다).
- 활동 7가지: `{"type":"write","prompt","example"?}`, `{"type":"trace","text"}`, `{"type":"opinion","prompt","sides":[가,나]}`, `{"type":"imagine","prompt","items":[…]}`, `{"type":"draw","prompt","panels":1|2|3}`, `{"type":"balance","pairs":[[가,나],…]}`, `{"type":"pick","q","options":[…],"answer"}`.
  한 주 안에서 활동 종류를 골고루 섞는다.
- `word.term`은 3학년 본문에 그대로 나와야 한다.
- 금지 낱말(제목·본문·퀴즈·활동·대화 질문 어디에도): 살해, 살인, 사망자, 시신, 폭행, 총격, 전쟁, 테러, 자살, 성범죄, 마약, 학대, 납치.

## 5. 쓰기 규칙
- 직접 새로 쓴다. 기사나 다른 신문 글을 베끼지 않는다. 실제 어린이 신문의 이름, 꼭지 이름, 캐릭터는 쓰지 않는다.
- 실제 인물은 공인만 이름을 쓴다. 그 밖의 등장인물은 지어낸 이름(하늘, 바다, 구름, 별)을 쓴다. 이 가족 아이들의 실제 이름이나 개인 정보는 어디에도 쓰지 않는다.
- 3학년 글은 3학년이 혼자 읽을 수 있는 말로, 1학년·유아 글은 더 짧고 쉬운 말로 쓴다. 겁주는 말 대신 궁금해지는 말로 쓴다.
- `parentTalk`는 정답이 없는 열린 질문으로 쓴다.

## 6. 검사
- `node tools/validate-content.mjs`를 돌린다. 오류가 난 파일은 오류 문구를 보고 한 번 다시 쓴다.
- 그래도 오류가 나면 그 파일을 지운다(그날은 앱이 비축 주제로 대신한다). 쓰던 주제의 `used`도 `null`로 되돌린다.

## 7. 올리기
1. `site/content/index.json`의 `issues`에 통과한 날짜를 넣고 날짜순으로 정렬한다.
2. `node tools/validate-content.mjs` → `0 errors`, `npm test` → 통과를 다시 확인한다.
3. 커밋 제목 `content: <월요일 날짜> 주`. 본문에는 날짜마다 `날짜 분야 제목`과 출처 주소를 한 줄씩 적는다(부모가 GitHub에서 한눈에 보도록). 지운 날이 있으면 "비축 주제로 대신함"이라고 적는다.
4. `main`에 push한다. GitHub Actions가 다시 검사하고 Pages에 내보낸다.

## 시험 실행 뒤 바뀔 수 있는 곳 (Task 1b 판정)
지금 내용은 기본값(웹 검색 사용, `main`에 push)이다. 첫 시험 실행 결과에 따라 이 칸을 고친다.
- 웹 검색을 쓸 수 없으면: 네트워크를 Full로 두고, 뉴스 RSS를 `curl`로 읽어 2번의 기준대로 고른다.
- `main`에 push할 수 없으면: `claude/content-<월요일 날짜>` 브랜치에 push하고, `.github/workflows/pages.yml`이 `claude/**` push에도 돌게 한다.
