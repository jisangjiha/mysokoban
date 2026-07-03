# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

농장 테마 소코반 퍼즐 게임. React 18 + Vite. 설계 근거는 `prd.md`(짧은 세션·직관성·부드러운 이동) 참고.

## 명령어

```bash
npm install        # 최초 1회
npm run dev        # 개발 서버 (Vite, HMR)
npm run build      # 프로덕션 빌드 → dist/
npm run preview    # 빌드 결과 미리보기
```

테스트 러너·린터·포매터는 설정되어 있지 않다. `npm test` 같은 명령은 없으니 만들어내지 말 것.

## 아키텍처

엔트리: `index.html` → `src/main.jsx` → `src/App.jsx`. 단일 컴포넌트 게임이며, 핵심은 아래 4가지 패턴이다.

### 1. 순수 로직과 UI의 분리
`src/sokoban.js`는 React 의존성이 전혀 없는 순수 함수만 담는다 (`parseLevel`, `isSolved`, `keyOf`). 좌표는 항상 `keyOf(x,y)` → `"x,y"` 문자열로 `Set`/`Map` 키에 쓴다. 이동 규칙·충돌·클리어 판정을 바꿀 때는 가능한 한 이 파일에서 처리하고 `App.jsx`는 호출만 하도록 유지.

### 2. `parseLevel`의 floor flood-fill (주의)
`floor`는 단순히 "벽이 아닌 칸"이 아니라 **플레이어 위치에서 BFS로 도달 가능한 내부 칸**만 담는다. 레벨 그리드 바깥의 빈 공간을 잔디로 그리지 않기 위한 것. 그래서 모든 레벨은 벽(`#`)으로 완전히 둘러싸여 있어야 하며, 새 레벨이 "잔디가 새어나간다" 싶으면 벽 누락을 의심할 것.

### 3. state ↔ ref 미러링 (App.jsx에서 가장 중요)
게임 상태는 `useState(game)`과 `useRef(gameRef)`로 **이중 보관**한다.
- `gameRef.current`가 진실의 원천 — `move`/`undo`/`restart` 콜백은 stale closure를 피하려 항상 `gameRef.current`를 읽는다 (그래서 콜백 deps에 `game`이 없다).
- `setGame`은 리렌더 트리거용.
- 모든 상태 변경은 **두 곳을 동시에** 갱신해야 한다 (`gameRef.current = next; setGame(next)`). 한쪽만 바꾸면 입력이 끊기거나 화면이 멈춘다.
- `historyRef`는 되돌리기용으로 이동 직전의 `game` 스냅샷을 쌓는다 (state 객체는 매 이동마다 새로 만들어 불변).

### 4. 렌더링 분리 = 부드러운 이동
정적 타일(잔디/우리/벽)은 `left`/`top` 절대배치로 한 번 그리고, **움직이는 엔티티(건초더미·농부)만** `transform: translate()`로 배치한다. CSS의 `.box, .player { transition: transform 0.13s ease }`가 칸 사이 미끄러짐을 만든다 (PRD의 "부드러운 이동" 요구사항의 구현체). 엔티티를 타일처럼 `left/top`으로 그리면 애니메이션이 깨지므로 이 구분을 유지할 것.

## 스프라이트 (`src/sprites.jsx`)
픽셀 아트는 이미지가 아니라 **문자 그리드(`SPRITES`) + 색 팔레트(`PALETTES`)** 로 정의하고, `Sprite` 컴포넌트가 SVG `<rect>`로 렌더한다 (가로 방향 같은 색은 RLE로 한 사각형으로 합침). 벡터라 어떤 셀 크기에서도 선명. 새 스프라이트 추가 = `SPRITES`에 문자 그리드 + `PALETTES`에 같은 키의 팔레트. 문자 하나 = 픽셀 하나, 팔레트에 없는 문자는 투명. 같은 그리드를 다른 팔레트로 렌더해 상태를 표현한다 (예: 건초가 우리에 안착하면 `hay` 대신 `hayOn` 팔레트 → 초록색).

## 레벨 (`src/levels.js`)
`LEVELS` 배열, 각 항목은 `{ name, grid }`이고 `grid`는 ASCII 문자열 배열. 기호:

| 기호 | 의미 |
| --- | --- |
| `#` | 벽 (울타리/나무) |
| `@` | 농부(플레이어) |
| `$` | 건초더미(상자) |
| `.` | 우리(목표) |
| `*` | 건초더미 + 우리(겹침) |
| `+` | 농부 + 우리(겹침) |
| (공백) | 바닥 |

레벨은 BFS 솔버로 풀이 가능함이 검증되었다고 주석에 명시돼 있으나 **솔버 코드는 레포에 없다** — 새 레벨을 추가하면 풀이 가능 여부를 직접 확인할 것. 셀 크기는 `App.jsx`에서 화면 크기·레벨 width/height에 맞춰 자동 계산된다.

## 진행도 / 잠금 해제
클리어한 레벨 인덱스를 `localStorage`(키: `farm-sokoban-progress-v1`)에 `Set`으로 저장. 잠금 해제 규칙은 `App.jsx`의 `i === 0 || cleared.has(i - 1) || cleared.has(i)` — 첫 단계, 또는 직전 단계를 깬 경우 열린다.

## 입력
키보드(방향키/WASD, `Z` 되돌리기, `R` 다시하기), 화면 D-패드 버튼, 터치 스와이프(보드 위 24px 이상 드래그), 햅틱 진동(`navigator.vibrate`)을 모두 `move/undo/restart`라는 동일한 액션으로 라우팅한다.
