import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LEVELS } from './levels'
import { isSolved, keyOf, parseLevel } from './sokoban'
import { PALETTES as PAL, Sprite, SPRITES as SPR } from './sprites'
import { fetchHarvest, saveHarvest } from './supabaseClient'

const STORAGE_KEY = 'farm-sokoban-progress-v1'

function loadProgress() {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'))
  } catch {
    return new Set()
  }
}

function saveProgress(set) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]))
  } catch {
    /* localStorage 사용 불가 시 무시 */
  }
}

// startCount: 누적 수확량(collected)은 새로고침·단계이동·다시하기에도 유지되는 값이라
// 초기화 시 이전 누적치를 이어받는다. (Supabase에 저장되는 그 숫자)
function initGame(layout, startCount = 0) {
  return {
    player: { ...layout.player },
    boxes: layout.boxes.map((b) => ({ ...b })),
    dir: 'right',
    moves: 0,
    pushes: 0,
    won: false,
    oranges: [], // 바닥에 떨어진 오렌지 { id, x, y }
    collected: startCount, // 누적 오렌지 수확량 (Supabase 영속)
  }
}

const ORANGE_DROP_CHANCE = 0.1 // 이동 시 오렌지가 떨어질 확률

function vibrate(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern)
  } catch {
    /* 미지원 무시 */
  }
}

export default function App() {
  const [idx, setIdx] = useState(0)
  const layout = useMemo(() => parseLevel(LEVELS[idx].grid), [idx])
  const [game, setGame] = useState(() => initGame(layout))
  const [cleared, setCleared] = useState(loadProgress)
  const [cell, setCell] = useState(44)
  const [frame, setFrame] = useState(320) // 점수판·게임판·조작부 공통 폭(=보드 외곽)
  const [showLevels, setShowLevels] = useState(false)

  const gameRef = useRef(game)
  const historyRef = useRef([])
  const boardRef = useRef(null)
  const touchRef = useRef(null)
  const orangeIdRef = useRef(0) // 떨어지는 오렌지의 고유 키 (단조 증가)
  const harvestRef = useRef(0) // 누적 수확량(=collected)의 진실의 원천, initGame 시드로 사용
  const saveTimerRef = useRef(null) // Supabase 저장 디바운스 타이머

  // 누적 수확량을 Supabase에 저장 (짧게 디바운스해 연속 변경을 합침)
  const persistHarvest = useCallback((count) => {
    harvestRef.current = count
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => saveHarvest(count), 300)
  }, [])

  // 최초 진입 시 Supabase에서 누적 수확량을 불러와 반영
  useEffect(() => {
    let alive = true
    fetchHarvest().then((v) => {
      if (!alive || v == null) return
      harvestRef.current = v
      const g = { ...gameRef.current, collected: v }
      gameRef.current = g
      setGame(g)
    })
    return () => {
      alive = false
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  // 단계 변경 시 상태 초기화 (누적 수확량은 이어받음)
  useEffect(() => {
    const g = initGame(layout, harvestRef.current)
    setGame(g)
    gameRef.current = g
    historyRef.current = []
  }, [layout])

  // 반응형 셀 크기 계산 (모바일/데스크톱)
  // outer(.app 내부 폭) 안에 보드 외곽(보드 + 프레임 패딩 20)이 들어가도록 셀을 정하고,
  // 그 보드 외곽 폭을 점수판·조작부와 공유해 세 요소의 너비를 통일한다.
  useEffect(() => {
    function update() {
      const outer = Math.min(window.innerWidth - 28, 500)
      const maxH = window.innerHeight - 320
      const c = Math.max(
        26,
        Math.floor(Math.min((outer - 20) / layout.width, maxH / layout.height, 60)),
      )
      setCell(c)
      setFrame(layout.width * c + 20) // 보드 + 프레임 패딩(10*2)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [layout])

  const markCleared = useCallback((i) => {
    setCleared((prev) => {
      if (prev.has(i)) return prev
      const next = new Set(prev)
      next.add(i)
      saveProgress(next)
      return next
    })
  }, [])

  const move = useCallback(
    (dx, dy) => {
      const g = gameRef.current
      if (g.won) return
      const nx = g.player.x + dx
      const ny = g.player.y + dy
      if (layout.walls.has(keyOf(nx, ny))) return

      const bi = g.boxes.findIndex((b) => b.x === nx && b.y === ny)
      let boxes = g.boxes
      let pushes = g.pushes

      if (bi !== -1) {
        const bx = nx + dx
        const by = ny + dy
        if (layout.walls.has(keyOf(bx, by))) return
        if (g.boxes.some((b) => b.x === bx && b.y === by)) return
        boxes = g.boxes.map((b, i) => (i === bi ? { ...b, x: bx, y: by } : b))
        pushes += 1
      }

      // 오렌지 줍기: 새 위치에 오렌지가 있으면 수집 (+1)
      let oranges = g.oranges
      let collected = g.collected
      const oi = oranges.findIndex((o) => o.x === nx && o.y === ny)
      const gotOrange = oi !== -1
      if (gotOrange) {
        oranges = oranges.filter((_, i) => i !== oi) // 새 배열 (불변)
        collected += 1
      }

      // 오렌지 떨어뜨리기: 10% 확률로 비어 있는 바닥 칸에 새 오렌지 생성
      if (Math.random() < ORANGE_DROP_CHANCE) {
        const occupied = new Set([keyOf(nx, ny)])
        boxes.forEach((b) => occupied.add(keyOf(b.x, b.y)))
        oranges.forEach((o) => occupied.add(keyOf(o.x, o.y)))
        const spots = []
        for (const k of layout.floor) if (!occupied.has(k)) spots.push(k)
        if (spots.length) {
          const [ox, oy] = spots[Math.floor(Math.random() * spots.length)].split(',').map(Number)
          oranges = [...oranges, { id: orangeIdRef.current++, x: ox, y: oy }] // 새 배열 (불변)
        }
      }

      historyRef.current.push(g)
      const dir = dx < 0 ? 'left' : dx > 0 ? 'right' : g.dir
      const won = isSolved(boxes, layout.targets)
      const next = { player: { x: nx, y: ny }, boxes, dir, moves: g.moves + 1, pushes, won, oranges, collected }
      gameRef.current = next
      setGame(next)
      vibrate(bi !== -1 ? 14 : 6)
      if (gotOrange) {
        vibrate([8, 24, 8])
        persistHarvest(collected) // 새 누적 수확량을 Supabase에 저장
      }
      if (won) {
        markCleared(idx)
        vibrate([20, 40, 30])
      }
    },
    [layout, idx, markCleared, persistHarvest],
  )

  const undo = useCallback(() => {
    const prev = historyRef.current.pop()
    if (!prev) return
    gameRef.current = prev
    setGame(prev)
    // 되돌리기로 수확량이 줄어들 수 있으니 Supabase도 맞춘다
    if (prev.collected !== harvestRef.current) persistHarvest(prev.collected)
  }, [persistHarvest])

  const restart = useCallback(() => {
    const g = initGame(layout, harvestRef.current) // 누적 수확량은 유지
    historyRef.current = []
    gameRef.current = g
    setGame(g)
  }, [layout])

  const goLevel = useCallback((i) => {
    if (i < 0 || i >= LEVELS.length) return
    setIdx(i)
    setShowLevels(false)
  }, [])

  // 키보드 입력
  useEffect(() => {
    const map = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      w: [0, -1],
      s: [0, 1],
      a: [-1, 0],
      d: [1, 0],
    }
    function onKey(e) {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (map[k]) {
        e.preventDefault()
        move(...map[k])
      } else if (k === 'z') {
        e.preventDefault()
        undo()
      } else if (k === 'r') {
        e.preventDefault()
        restart()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move, undo, restart])

  // 스와이프 제스처
  useEffect(() => {
    const el = boardRef.current
    if (!el) return
    function start(e) {
      const t = e.touches[0]
      touchRef.current = { x: t.clientX, y: t.clientY }
    }
    function end(e) {
      const s = touchRef.current
      if (!s) return
      const t = e.changedTouches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      touchRef.current = null
      if (Math.max(ax, ay) < 24) return
      if (ax > ay) move(dx > 0 ? 1 : -1, 0)
      else move(0, dy > 0 ? 1 : -1)
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchend', end, { passive: true })
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchend', end)
    }
  }, [move])

  // 정적 타일 (바닥/우리/벽)
  const tiles = []
  for (const k of layout.floor) {
    const [x, y] = k.split(',').map(Number)
    tiles.push(
      <div
        key={'f' + k}
        className={'tile floor' + ((x + y) % 2 ? ' alt' : '')}
        style={{ left: x * cell, top: y * cell, width: cell, height: cell }}
      >
        <Sprite map={SPR.grass} palette={PAL.grass} />
        {layout.targets.has(k) && <Sprite map={SPR.target} palette={PAL.target} className="overlay" />}
      </div>,
    )
  }
  for (const k of layout.walls) {
    const [x, y] = k.split(',').map(Number)
    tiles.push(
      <div
        key={'w' + k}
        className="tile wall"
        style={{ left: x * cell, top: y * cell, width: cell, height: cell }}
      >
        <Sprite map={SPR.wall} palette={PAL.wall} />
      </div>,
    )
  }

  const onTarget = (b) => layout.targets.has(keyOf(b.x, b.y))
  const total = LEVELS.length
  const isLast = idx + 1 >= total

  return (
    <div className="app" style={{ '--frame': frame + 'px' }}>
      <header className="topbar">
        <div className="title">농장 소코반</div>
        <div className="sub">건초더미를 우리 안으로 모두 밀어 넣으세요</div>
      </header>

      <div className="hud">
        <button
          className="lvbadge"
          onClick={() => setShowLevels((v) => !v)}
          aria-expanded={showLevels}
        >
          <span className="k">단계</span>
          <span className="v">{idx + 1}</span>
          <span className="cx">/{total} ▾</span>
        </button>

        <div className="track" role="img" aria-label={`진행 ${cleared.size}/${total}단계`}>
          {LEVELS.map((_, i) => (
            <span
              key={i}
              className={'pip' + (i === idx ? ' cur' : cleared.has(i) ? ' done' : '')}
            />
          ))}
        </div>

        <div className="stats">
          <div className="st">
            <span className="ic">
              <Sprite map={SPR.boot} palette={PAL.boot} />
            </span>
            <span className="lab">이동</span>
            <span className="num">{game.moves}</span>
          </div>
          <div className="st">
            <span className="ic">
              <Sprite map={SPR.box} palette={PAL.hay} />
            </span>
            <span className="lab">밀기</span>
            <span className="num">{game.pushes}</span>
          </div>
          <div className="st">
            <span className="ic">
              <Sprite map={SPR.orange} palette={PAL.orange} />
            </span>
            <span className="lab">수확</span>
            {/* 수확 순간에만 한 번 튀는 강조 (collected 바뀔 때 remount) */}
            <span className="num pop" key={game.collected}>
              {game.collected}
            </span>
          </div>
        </div>
      </div>

      {showLevels && (
        <div className="levelgrid">
          {LEVELS.map((lv, i) => {
            const unlocked = i === 0 || cleared.has(i - 1) || cleared.has(i)
            return (
              <button
                key={i}
                disabled={!unlocked}
                className={'lvbtn' + (cleared.has(i) ? ' done' : '') + (i === idx ? ' cur' : '')}
                onClick={() => goLevel(i)}
                title={lv.name}
              >
                {unlocked ? i + 1 : '🔒'}
                {cleared.has(i) && <span className="check">✓</span>}
              </button>
            )
          })}
        </div>
      )}

      <div className="boardwrap">
        <div
          className="board"
          key={idx}
          ref={boardRef}
          style={{ width: layout.width * cell, height: layout.height * cell }}
        >
          {tiles}

          {game.oranges.map((o) => (
            <div
              key={o.id}
              className="orange"
              style={{ left: o.x * cell, top: o.y * cell, width: cell, height: cell }}
            >
              <Sprite map={SPR.orange} palette={PAL.orange} />
            </div>
          ))}

          {game.boxes.map((b) => {
            const on = onTarget(b)
            return (
              <div
                key={b.id}
                className={'box' + (on ? ' on' : '')}
                style={{ width: cell, height: cell, transform: `translate(${b.x * cell}px, ${b.y * cell}px)` }}
              >
                {/* 위치가 바뀔 때만 remount → 밀린 순간 bump 재생 */}
                <div className="bump" key={keyOf(b.x, b.y)}>
                  <Sprite map={SPR.box} palette={on ? PAL.hayOn : PAL.hay} />
                </div>
              </div>
            )
          })}

          <div
            className="player"
            style={{ width: cell, height: cell, transform: `translate(${game.player.x * cell}px, ${game.player.y * cell}px)` }}
          >
            {/* 위치가 바뀔 때만 remount → 한 걸음마다 hop 재생 */}
            <div className="hop" key={keyOf(game.player.x, game.player.y)}>
              <Sprite map={SPR.player} palette={PAL.player} flip={game.dir === 'left'} />
            </div>
          </div>

          {game.won && (
            <div className="win">
              <div className="wincard">
                <div className="winemoji">🎉</div>
                <div className="wintitle">{idx + 1}단계 클리어!</div>
                <div className="winstat">
                  이동 {game.moves} · 밀기 {game.pushes}
                </div>
                {isLast && <div className="allclear">모든 단계 완료! 멋져요!</div>}
                <div className="winbtns">
                  <button className="btn ghost" onClick={restart}>
                    다시하기
                  </button>
                  {isLast ? (
                    <button className="btn primary" onClick={() => goLevel(0)}>
                      처음으로
                    </button>
                  ) : (
                    <button className="btn primary" onClick={() => goLevel(idx + 1)}>
                      다음 단계 →
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="controls">
        <div className="dpad">
          <button className="db up" onClick={() => move(0, -1)} aria-label="위로">
            ▲
          </button>
          <button className="db left" onClick={() => move(-1, 0)} aria-label="왼쪽">
            ◀
          </button>
          <button className="db right" onClick={() => move(1, 0)} aria-label="오른쪽">
            ▶
          </button>
          <button className="db down" onClick={() => move(0, 1)} aria-label="아래로">
            ▼
          </button>
        </div>
        <div className="actions">
          <button className="btn" onClick={undo}>
            되돌리기
          </button>
          <button className="btn" onClick={restart}>
            다시하기
          </button>
        </div>
      </div>

      <footer className="foot">방향키 / WASD · 화면 스와이프 · Z 되돌리기 · R 다시하기</footer>
    </div>
  )
}
