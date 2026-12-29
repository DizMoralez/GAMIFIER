// Tiny pixel icons for statuses and the shield. Rows of palette letters, drawn as SVG rects.
const ICONS = {
  'wx-clear': {
    pal: { y: '#ffd23e', h: '#fff3a6', o: '#e89a26' },
    rows: ['.....oo.....', '.o...oo...o.', '..o......o..', '....oooo....', '...ohhyyo...', 'oo.ohyyyo.oo', 'oo.oyyyyo.oo', '...oyyyyo...', '....oooo....', '..o......o..', '.o...oo...o.', '.....oo.....'],
  },
  'wx-moon': {
    pal: { m: '#fff3c4', s: '#d9c98c' },
    rows: ['....mmmm....', '..mmmm......', '.mmmm.......', '.mmm........', 'mmmm........', 'mmmm........', 'mmmmm.......', 'mmmmmm.....m', '.mmmmmmmmmm.', '.smmmmmmmms.', '..ssmmmmss..', '....ssss....'],
  },
  'wx-cloudy': {
    pal: { w: '#ffffff', b: '#8c8c8c', y: '#ffd23e' },
    rows: ['.......yy...', '....bbbyyy..', '...bwwwbyyy.', '..bwwwwwbbb.', '.bwwwwwwwwwb', 'bwwwwwwwwwwb', 'bwwwwwwwwwwb', '.bbbbbbbbbb.'],
  },
  'wx-overcast': {
    pal: { w: '#cfcfcf', b: '#6e6e6e' },
    rows: ['....bbbb....', '...bwwwwbb..', '..bwwwwwwwb.', '.bwwwwwwwwwb', 'bwwwwwwwwwwb', 'bwwwwwwwwwwb', '.bbbbbbbbbb.'],
  },
  'wx-fog': {
    pal: { b: '#9a9a9a' },
    rows: ['..bbbbbbb...', '............', 'bbbbbbbbbb..', '............', '..bbbbbbbbbb', '............', 'bbbbbbbb....', '............', '...bbbbbbb..'],
  },
  'wx-rain': {
    pal: { w: '#cfcfcf', b: '#6e6e6e', r: 'var(--ink)' },
    rows: ['...bbbb.....', '..bwwwwbbb..', '.bwwwwwwwwb.', 'bwwwwwwwwwwb', '.bbbbbbbbbb.', '..r...r...r.', '.r...r...r..', '............', '...r...r....', '..r...r.....'],
  },
  'wx-snow': {
    pal: { s: 'var(--ink)', w: 'var(--ink-soft)' },
    rows: ['.....s.....', '..s..s..s..', '...s.s.s...', '.s..sws..s.', '..s.sws.s..', 'ssswwwwwsss', '..s.sws.s..', '.s..sws..s.', '...s.s.s...', '..s..s..s..', '.....s.....'],
  },
  'wx-storm': {
    pal: { w: '#b0b0b0', b: '#5c5c5c', y: '#ffd23e' },
    rows: ['...bbbb.....', '..bwwwwbbb..', '.bwwwwwwwwb.', 'bwwwwwwwwwwb', '.bbbbbbbbbb.', '.....yyy....', '....yyy.....', '...yyyyy....', '.....yy.....', '....yy......', '....y.......'],
  },
  coin: {
    pal: { k: '#3b2416', y: '#f4c430', h: '#fff2a8' },
    rows: ['....kkkk....', '..kkyyyykk..', '.kyyyhhyyyk.', '.kyhhkkyyyk.', 'kyyhkyykyyyk', 'kyyhkyyyyyyk', 'kyyhkyyyyyyk', 'kyyhkyykyyyk', '.kyyykkyyyk.', '.kyyyyyyyyk.', '..kkyyyykk..', '....kkkk....'],
  },
  sword: {
    pal: { k: '#1a1420', w: '#ffffff', y: '#f4c430', b: '#b06a34' },
    rows: ['.........kk.', '........kwwk', '.......kwwk.', '......kwwk..', '.....kwwk...', '.k..kwwk....', '.kkkwwk.....', '..kyyk......', '..kyyk......', '.kbkkyk.....', 'kbk..k......', 'kk..........'],
  },
  scroll: {
    pal: { k: '#1a1420', c: '#f6e7bd' },
    rows: ['..kkkkkkkk..', '.kccccccccck', '.kckkkkkkck.', '..kccccccck.', '..kckkkkcck.', '..kccccccck.', '..kckkkkkck.', '.kccccccccck', '.kkkkkkkkkk.'],
  },
  hourglass: {
    pal: { k: '#1a1420', g: '#aeb6c8', w: '#ffffff', s: '#e8b84a' },
    rows: ['.kkkkkkkk.', '.kggggggk.', '..kwssswk.', '...kwswk..', '....ksk...', '...kwswk..', '..kwwswwk.', '.kggggggk.', '.kkkkkkkk.'],
  },
  chest: {
    pal: { k: '#1a1420', b: '#b06a34', g: '#f4c430' },
    rows: ['..kkkkkkkk..', '.kbbbggbbbk.', 'kbbbbggbbbbk', 'kkkkkggkkkkk', 'kbbbkggkbbbk', 'kbbbbkkbbbbk', 'kbbbbbbbbbbk', 'kkkkkkkkkkkk'],
  },
  gear: {
    pal: { k: '#1a1420', g: '#d6dae8' },
    rows: ['....kk....', '..k.gg.k..', '..kggggk..', '.kggkkggk.', 'kggk..kggk', 'kggk..kggk', '.kggkkggk.', '..kggggk..', '..k.gg.k..', '....kk....'],
  },
  lotus: {
    pal: { k: '#4a1230', h: '#ffb3cb', p: '#ff6f9c', d: '#c93a72', g: '#4fae5a', e: '#1f6b4a' },
    rows: [
      '........k........',
      '.......khk.......',
      '..k...khhhk...k..',
      '.khk.khhphhk.khk.',
      '.khhkkhppphkkhhk.',
      '.khpkhhppphhkphk.',
      'k.kpkhppppphkpk.k',
      'khkkkhppppphkkkhk',
      'khhpkhppdpphkphhk',
      '.khppkppdppkpphk.',
      '.kdpppkpdpkpppdk.',
      '..kddddkdkddddk..',
      '.eekkkkkkkkkkkee.',
      'eggggegggggegggge',
      '.eeeeeeeeeeeeeee.',
    ],
  },
  // YANCHI in the lotus position: curls, leopard cardigan, eyes shut
  meditate: {
    pal: { C: '#5a331f', H: '#6e4a35', P: '#565656', S: '#d98f68', W: '#d5d0c6', c: '#dcb679', h: '#3b261d', k: '#1a1411', m: '#5b3a2a', p: '#2e2e2e', r: '#c9705a', s: '#f3b88f', w: '#f7f4ee' },
    rows: [
      '............kkk..kkk............',
      '.........kkkhhhkkhhhkkk.........',
      '.......kkhHHHhhhhhhHHHhkk.......',
      '......khhHhhhHHhhHHhhhHhhk......',
      '.....khhHhhHhhhhhhhhHhhHhhk.....',
      '.....khHhhHhhhhsshhhhHhhHhk.....',
      '....khhHhhhhhsssssshhhhhHhhk....',
      '....khHhhhhhsssssssshhhhhHhk....',
      '...khhHhhhsssssssssssshhhHhhk...',
      '...khHhhhsksskssssksskshhhHhk...',
      '....khhhhsskksssssskksshhhhk....',
      '....khHhhrssssSssSssssrhhHhk....',
      '...khHhhhrssmmmmmmmmssrhhhHhk...',
      '...kkhhhhhsssrrrrrrssshhhhhkk...',
      '.....kkkkkksssmmmmssskkkkkk.....',
      '........kkkkSSSSSSSSkkkk........',
      '......kkcckkwsssssswkkcckk......',
      '....kkcccCckwwsssswwkcCccckk....',
      '...kccCCccckwwwwwwwwkcccCCcck...',
      '...kcCCccCckwwWwwWwwkcCccCCck...',
      '..kcccccCCckwwWwwWwwkcCCccccck..',
      '..kcCckcccckwwWwwWwwkcccckcCck..',
      '.kccCckcCcckwwWwwWwwkccCckcCcck.',
      '.kcccckccCkkkkkkkkkkkkCcckcccck.',
      '.kkssskkkkpppkkkkkkpppkkkkssskk.',
      'kpPsssspPPpppksssskpppPPpssssPpk',
      'kppkkkkppPPpksSssSskpPPppkkkkppk',
      'kpPPppppppppkkkkkkkkppppppppPPpk',
      '.kpppPPPPPpppppkkpppppPPPPPpppk.',
      '..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..',
    ],
  },
  note: {
    pal: { k: 'var(--ink)' },
    rows: [
      '..kkkkkk',
      '..kkkkkk',
      '..k....k',
      '..k....k',
      '.kk...kk',
      'kkk..kkk',
      '.k....k.',
    ],
  },
  shield: {
    pal: { o: '#1d3b5a', f: '#6bb7e6', h: '#bfe3f7' },
    rows: [
      'ooooooo',
      'ohhffoo',
      'ohfffoo',
      'offfffo',
      'offfffo',
      '.offfo.',
      '..ofo..',
      '...o...',
    ],
  },
};

// dim: greyed out, for a shield that is used up.
// size: screen pixels per icon pixel.
export function iconSvg(name, dim = false, size = 2) {
  const { pal, rows } = ICONS[name];
  const rects = rows.flatMap((row, y) => [...row].map((c, x) => (
    pal[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>` : ''
  ))).join('');
  return `<svg class="icon icon-${name}${dim ? ' dim' : ''}" width="${rows[0].length * size}" height="${rows.length * size}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
