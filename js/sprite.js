// YANCHI, 32x40: curly hair, signature mustache, triangle soul patch,
// leopard cardigan over a white tee, black pants, black high-tops.
// tools/make_icons.py reads the rows and palette too, for the app icons.
export const SPRITE = [
  '.......kkjhHHhHHhHHjhhkk........',
  '......kjhHHHhhHhhHhHHjhhk.......',
  '.....khHHHhhHjhhHjhHHHHhHk......',
  '....kjhHvhhHvhhHvhhHvHhjvhk.....',
  '...kjHHhhhhhhhhhhhhhhhhHHhhk....',
  '...kHHHjhhHjhhHjhhHjhhHHHHHk....',
  '..khjHvhhHvhhHvhhHvhhHvhHHvhk...',
  '..khHHhhhhhhHjhhjhhHhhhhHHhhk...',
  '..khjjhhHhhhsshHshsshhhhHjhhk...',
  '..kHHHhHvhsssssssssssshHHHhHk...',
  '..khHhhhhhsuuussssuuushhHhhhk...',
  '..khhhHjshssWesssseWsshshhHjk...',
  '...khHvhSssseessSseessSShHvk....',
  '....kkkhsssssssSSsssssSskkk.....',
  '.......kHsssuvuuuuvussSk........',
  '........kksuussnnssuuSk.........',
  '.........kussssssssssuk.........',
  '..........ksssuvuussSk..........',
  '...........ksssuussSk...........',
  '............kSSSSSSk............',
  '........kkkkkSssssskkkkk........',
  '......kkLLLLLkttttkLLLLLkk......',
  '.....kLLLLLLltttttTdLLLLLLk.....',
  '....kLLdlLLLltttttTdLdlLLLLk....',
  '....kDLLkLdlltttttTdLLLkLLDk....',
  '....kDLLkLLLltttttTdLLLkdlDk....',
  '....kdlLkLLLltttttTdLLLkdLDk....',
  '....kdLLkdlLltttttTddlLkLLDk....',
  '....kDLLkLLLltttttTddLLkLLdk....',
  '....kDLLkLLdltttttTdLLLkLLDk....',
  '....kDdlkLLLltttttTdLLdkLLDk....',
  '....kDLLkLdlltttttTdLLLkLdlk....',
  '....kssskppPpppppppppppksssk....',
  '....kssSkkpPppppppPpppkkssSk....',
  '.....kkk.kpPpppkkpPpppk.kkk.....',
  '.........kpPpppkkpPpppk.........',
  '.........kbbgbbkkbbgbbk.........',
  '........kbbgbbbkkbbbgbbk........',
  '.......kwwwwwwwkkwwwwwwwk.......',
  '........kkkkkkk..kkkkkkk........',
];

export const PALETTE = {
  k: '#1d1b20', // outline
  h: '#33221a', // hair
  H: '#56392a', // hair light
  j: '#7e5a40', // hair shine
  s: '#f1c69e', // skin
  S: '#d6a07a', // skin shade
  e: '#1d1b20', // eyes
  W: '#ffffff', // eye catchlight
  u: '#24170f', // mustache, brows, chin triangle
  v: '#4a3020', // hair/mustache sheen
  n: '#a8604c', // mouth
  L: '#d99a45', // leopard
  l: '#f0c27a', // leopard light
  d: '#3a2414', // leopard spots
  D: '#b97c32', // leopard shade
  t: '#f6f5f0', // tee
  T: '#d8d6cf', // tee shade
  p: '#17171a', // pants
  P: '#34343c', // pants light
  b: '#1b1b1f', // high-tops
  g: '#55555e', // laces
  w: '#f4f3ee', // soles
};

export function spriteSvg() {
  const rects = SPRITE.flatMap((row, y) => [...row].map((c, x) => (
    PALETTE[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETTE[c]}"/>` : ''
  ))).join('');
  return `<svg viewBox="0 0 ${SPRITE[0].length} ${SPRITE.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
