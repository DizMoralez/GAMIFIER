// Tiny pixel icons for statuses and the shield. Rows of palette letters, drawn as SVG rects.
const ICONS = {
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
  meditate: {
    pal: { k: '#262626', h: '#4a2c25', s: '#f2cfb8', w: '#f6f6f4', b: '#3fae5a' },
    rows: [
      '......kkkkk......',
      '.....khhhhhk.....',
      '.....khhhhhk.....',
      '.....khssshk.....',
      '.....kkssskk.....',
      '......kkskk......',
      '....kkwwwwwkk....',
      '...kwwwwwwwwwk...',
      '..kwwkwwwwwkwwk..',
      '..kwkkwwwwwkkwk..',
      '.kwwkkwwwwwkkwwk.',
      '.kssbbbbbbbbbssk.',
      'kbbsssbsssbsssbbk',
      'kbbbbbbkkkbbbbbbk',
      '.kkkkkkkkkkkkkkk.',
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
