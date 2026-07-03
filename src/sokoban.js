// 순수 게임 로직 (UI 의존성 없음)
//
// 그리드 기호:
//   #  벽(울타리/나무)
//   @  농부(플레이어)        +  농부 + 우리(겹침)
//   $  건초더미(상자)        *  건초더미 + 우리(겹침)
//   .  우리(목표 지점)       (공백) 바닥/외부

export const keyOf = (x, y) => `${x},${y}`

/**
 * ASCII 그리드를 게임 상태로 파싱한다.
 * floor 는 플레이어에서 BFS 로 도달 가능한 "내부" 칸만 담는다
 * (외부 여백을 잔디로 그리지 않기 위함).
 */
export function parseLevel(grid) {
  const walls = new Set()
  const targets = new Set()
  const open = new Set() // 벽이 아닌 모든 칸
  const boxes = []
  let player = null
  let id = 0
  const height = grid.length
  let width = 0

  grid.forEach((row, y) => {
    width = Math.max(width, row.length)
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]
      const k = keyOf(x, y)
      if (ch === '#') {
        walls.add(k)
        continue
      }
      open.add(k)
      if (ch === '.' || ch === '*' || ch === '+') targets.add(k)
      if (ch === '$' || ch === '*') boxes.push({ id: id++, x, y })
      if (ch === '@' || ch === '+') player = { x, y }
    }
  })

  // 플레이어 기준 도달 가능한 내부 바닥만 계산
  const floor = new Set()
  if (player) {
    const stack = [keyOf(player.x, player.y)]
    while (stack.length) {
      const k = stack.pop()
      if (floor.has(k) || !open.has(k)) continue
      floor.add(k)
      const [x, y] = k.split(',').map(Number)
      stack.push(keyOf(x + 1, y), keyOf(x - 1, y), keyOf(x, y + 1), keyOf(x, y - 1))
    }
  }

  return { width, height, walls, targets, floor, boxes, player }
}

/** 모든 건초더미가 우리 위에 올라가 있으면 클리어. */
export function isSolved(boxes, targets) {
  return boxes.every((b) => targets.has(keyOf(b.x, b.y)))
}
