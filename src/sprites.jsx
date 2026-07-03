// 픽셀 아트 스프라이트 — 각 스프라이트는 문자 그리드 + 팔레트로 정의한다.
// SVG <rect> 로 렌더하므로 벡터 = 어떤 크기에서도 선명한 픽셀(계단 없는 확대).
// 가로 방향 같은 색은 RLE 로 한 사각형으로 합쳐 rect 수를 줄인다.

const P = (map) => map // 가독성용 별칭

export const SPRITES = {
  // 농부 (오른쪽을 봄)
  player: P([
    '................',
    '................',
    '.....hhhhh......',
    '....hhhhhhh.....',
    '...HHHHHHHHH....',
    '.....sssss......',
    '.....sseses.....',
    '.....sssss......',
    '....aavvvvaa....',
    '...aavvvvvvaa...',
    '...aavVvvVvaa...',
    '....vvvvvvvv....',
    '....vvv..vvv....',
    '....vv....vv....',
    '...bbb....bbb...',
    '................',
  ]),

  // 건초더미 (상자)
  box: P([
    '................',
    '..oooooooooooo..',
    '.oggrggggggrggo.',
    '.oGgrgGgggGrgGo.',
    '.oggrggggggrggo.',
    '.oGgrgGggGgrgGo.',
    '.oggrggggggrggo.',
    '.oGgrgGgggGrgGo.',
    '.oggrggggggrggo.',
    '.oGgrgGggGgrgGo.',
    '.oggrggggggrggo.',
    '.oGgrgGgggGrgGo.',
    '.oggrggggggrggo.',
    '.oGgrgGggGgrgGo.',
    '.oggrggggggrggo.',
    '..oooooooooooo..',
  ]),

  // 울타리/나무 벽
  wall: P([
    'eeeeeeeeeeeeeeee',
    'elllllllllllllld',
    'emmmmmmmmmmmmmmd',
    'emmmmmmdmmmmmmmd',
    'emmmmmmdmmmmmmmd',
    'eddddddddddddddd',
    'elllllllllllllld',
    'emmmmmdmmmmmmmmd',
    'emmmmmdmmmmmmmmd',
    'emmmmmdmmmmmmmmd',
    'eddddddddddddddd',
    'elllllllllllllld',
    'emmmmmmmmmdmmmmd',
    'emmmmmmmmmdmmmmd',
    'emmmmmmmmmdmmmmd',
    'eeeeeeeeeeeeeeee',
  ]),

  // 잔디 바닥 (살짝 풀잎 텍스처)
  grass: P([
    'gggggggggggggggg',
    'gggggggdgggggggg',
    'gglggggggggggdgg',
    'gggggggggggggggg',
    'ggggggdggggglggg',
    'gggggggggggggggg',
    'glgggggggdgggggg',
    'gggggggggggggggg',
    'ggggggggggggdggg',
    'gggdgggggggggggg',
    'ggggggglgggggggg',
    'gggggggggggggggg',
    'gldgggggggggdggg',
    'gggggggggggggggg',
    'ggggggggdgggglgg',
    'gggggggggggggggg',
  ]),

  // 오렌지 (움직일 때 가끔 바닥에 떨어지는 수집 아이템)
  orange: P([
    '................',
    '................',
    '........l.......',
    '.......sl.......',
    '......OOOO......',
    '.....OooooO.....',
    '....OhhooooO....',
    '....OhoooooO....',
    '...OooooooooO...',
    '...OooooooooO...',
    '...OooooooooO...',
    '....OooooooO....',
    '....OooooooO....',
    '.....OooooO.....',
    '......OOOO......',
    '................',
  ]),

  // 이동 카운터 아이콘 — 농부의 장화
  boot: P([
    '................',
    '................',
    '.......LL.......',
    '......LLLL......',
    '......LLLL......',
    '......LLLL......',
    '......LLLL......',
    '......LLLL......',
    '......LLLLL.....',
    '......LLLLLLLL..',
    '.....LLLLLLLLLL.',
    '.....LLLLLLLLLL.',
    '.....SSSSSSSSSS.',
    '......SSSSSSSS..',
    '................',
    '................',
  ]),

  // 우리 (목표 지점) — 모서리 기둥 + 가운데 표식
  target: P([
    '................',
    '................',
    '................',
    '....pp....pp....',
    '....p......p....',
    '................',
    '.......cc.......',
    '.......cc.......',
    '................',
    '................',
    '....p......p....',
    '....pp....pp....',
    '................',
    '................',
    '................',
    '................',
  ]),

}

export const PALETTES = {
  player: {
    h: '#f0cf6b', // 밀짚모자 윗부분
    H: '#cf9b3a', // 모자 챙
    s: '#f3c089', // 피부
    e: '#2a1a0e', // 눈
    a: '#d2593f', // 셔츠/팔
    v: '#3f7cc0', // 멜빵바지
    V: '#2c5a93', // 멜빵 어두운 부분
    b: '#5a3a1e', // 장화
  },
  hay: { o: '#8a5a1f', g: '#e8b24a', G: '#cf9433', r: '#7a4a18' },
  hayOn: { o: '#236a14', g: '#92d651', G: '#6fc23e', r: '#236a14' }, // 우리에 안착 = 초록 건초
  orange: { o: '#f59331', O: '#d4701a', h: '#ffc06b', s: '#7a4a18', l: '#5aa83a' },
  boot: { L: '#d9a95c', S: '#8a5a1f' }, // 장화 가죽 / 밑창
  wall: { e: '#3f2a14', d: '#6b4423', m: '#84582c', l: '#9c6a36' },
  grass: { g: '#7cba3f', d: '#6aa636', l: '#9bd457' },
  target: { p: '#5b3c1d', c: '#caa24a' },
}

/** 픽셀 그리드를 SVG 사각형들로 렌더 (가로 RLE 압축). */
export function Sprite({ map, palette, className, flip }) {
  const h = map.length
  let w = 0
  for (const row of map) w = Math.max(w, row.length)

  const rects = []
  for (let y = 0; y < h; y++) {
    const row = map[y]
    let x = 0
    while (x < row.length) {
      const c = row[x]
      let len = 1
      while (x + len < row.length && row[x + len] === c) len++
      const fill = palette[c]
      if (fill) {
        rects.push(<rect key={y + '_' + x} x={x} y={y} width={len} height={1} fill={fill} />)
      }
      x += len
    }
  }

  return (
    <svg
      className={'sprite' + (className ? ' ' + className : '')}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {rects}
    </svg>
  )
}
