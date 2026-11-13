// Tiny pixel icons for statuses and the shield. Rows of palette letters, drawn as SVG rects.
const ICONS = {
  flower: {
    pal: { p: '#f48fb1', y: '#ffd24a', g: '#3fae5a', k: '#262626' },
    rows: [
      '..kkk..',
      '.kpppk.',
      'kpppppk',
      'kppyppk',
      'kpppppk',
      '.kpppk.',
      '..kgk..',
      '.gkgkg.',
      '..kgk..',
    ],
  },
  note: {
    pal: { k: '#262626' },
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
export function iconSvg(name, dim = false) {
  const { pal, rows } = ICONS[name];
  const rects = rows.flatMap((row, y) => [...row].map((c, x) => (
    pal[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${pal[c]}"/>` : ''
  ))).join('');
  return `<svg class="icon${dim ? ' dim' : ''}" width="${rows[0].length * 2}" height="${rows.length * 2}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
