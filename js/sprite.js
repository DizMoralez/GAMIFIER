// YANCHI, 20x25: curly hair, leopard cardigan, black pants, black high-tops.
// tools/make_icons.py reads the rows and palette too, for the app icons.
export const SPRITE = [
  '......kk.kk.kk......',
  '.....khhkhhkhhk.....',
  '...kkhHhhhHhhHhkk...',
  '..khhhhHhhhhHhhhhk..',
  '..khHhhsssssshhHhk..',
  '.khhHhsssssssshHhhk.',
  'khHhhsskssssksshhHhk',
  '.khhHssssssssssHhhk.',
  'khHhhssssmmsssshhHhk',
  '.khHhhksssssskhhHhk.',
  'khHhHkLdttttdLkHhHhk',
  '.kkhkLLdttttLdLkhkk.',
  '..kdLLkdLttLdkLLdk..',
  '..kLLdkLdttLLkdLLk..',
  '..kLdLkLLttdLkLdLk..',
  '..kdLLkdLttLdkLLdk..',
  '..kssskkkkkkkksssk..',
  '..kkk.kppppppk.kkk..',
  '......kppppppk......',
  '......kpPkkPpk......',
  '......kppkkppk......',
  '.....kbwbkkbwbk.....',
  '....kbbbbkkbbbbk....',
  '....kwwwwkkwwwwk....',
  '....kkkkkkkkkkkk....',
];

export const PALETTE = {
  k: '#262626',
  h: '#3f2a1c',
  H: '#6b4a32',
  s: '#f2c79b',
  m: '#c98f68',
  L: '#d9a04e',
  d: '#3a2617',
  t: '#f4f4f0',
  p: '#161616',
  P: '#3d3d3d',
  b: '#1c1c1c',
  w: '#f4f4f0',
};

export function spriteSvg() {
  const rects = SPRITE.flatMap((row, y) => [...row].map((c, x) => (
    PALETTE[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETTE[c]}"/>` : ''
  ))).join('');
  return `<svg viewBox="0 0 ${SPRITE[0].length} ${SPRITE.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
