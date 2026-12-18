// Ustaad body map: front and back anatomical figure (shapes adapted from Charaiveti's body explorer).
// Muscles are drawn for the figure's left half and mirrored.
export const MUSCLE_NAMES = { traps: 'Traps', delts: 'Shoulders', chest: 'Chest', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques',
  lats: 'Lats', upperback: 'Upper back', lowerback: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Inner thighs', calves: 'Calves', tibialis: 'Shins' };
export function build(view, sex) {
    const fem = sex === 'female';
    const S = fem ? 56 : 48;      // outer shoulder x (smaller = broader)
    const W = fem ? 72 : 68;      // waist x
    const H = fem ? 58 : 64;      // hip x (smaller = wider hips)
    const T = fem ? 3 : 0;        // thigh widen
    const base = [];
    const mus = [];
    // ---------- silhouette (neutral) ----------
    base.push(`<path d="M100,78 L86,80 Q${S + 8},84 ${S},${102} L${S + 12},${150} Q${W - 6},${180} ${W},${200} Q${H - 4},${222} ${H},${244} L${H + 2},${262} L100,${268} Z"/>`);
    // arm
    base.push(`<path d="M${S + 4},92 Q${S - 10},102 ${S - 12},${130} L${S - 22},${178} L${S - 30},${244} L${S - 20},${248} L${S - 6},${182} L${S + 12},${140} Z"/>`);
    base.push(`<ellipse cx="${S - 25}" cy="262" rx="8" ry="15" transform="rotate(8 ${S - 25} 262)"/>`);
    // leg
    base.push(`<path d="M${H},250 Q${H - 6 - T},300 ${H + 4},${350} Q${H + 2},${385} ${H + 10},${428} L${H + 22},${430} Q${H + 26},${390} ${H + 26},${350} Q${97 - T / 2},${300} 99,268 Z"/>`);
    base.push(`<ellipse cx="${H + 14}" cy="437" rx="11" ry="6"/>`);
    // neck + head
    base.push(`<path d="M90,58 L88,82 L100,84 L100,58 Z"/>`);
    const head = `<ellipse cx="100" cy="36" rx="21" ry="26" class="bm-head"/>` +
      (fem && view === 'front' ? `<path d="M79,36 Q76,8 100,8 Q124,8 121,36 Q124,60 128,70 L118,66 Q122,40 112,24 Q100,34 84,30 Q80,46 82,66 L72,70 Q78,58 79,36 Z" class="bm-hair"/>` : '') +
      (fem && view === 'back' ? `<path d="M78,38 Q76,8 100,8 Q124,8 122,38 Q126,60 130,72 L70,72 Q74,60 78,38 Z" class="bm-hair"/>` : '');

    if (view === 'front') {
      mus.push(['traps', `<path d="M90,66 Q86,80 ${S + 12},88 L90,86 Z"/>`]);
      mus.push(['delts', `<path d="M${S + 14},88 Q${S - 8},90 ${S - 10},${128} Q${S},${118} ${S + 14},${110} Q${S + 18},96 ${S + 14},88 Z"/>`]);
      mus.push(['chest', fem
        ? `<path d="M99,90 L99,124 Q86,136 ${S + 18},128 Q${S + 12},108 ${S + 18},92 Q84,86 99,90 Z"/>`
        : `<path d="M99,90 L99,126 Q84,132 ${S + 16},124 Q${S + 12},104 ${S + 18},92 Q82,86 99,90 Z"/>`]);
      mus.push(['biceps', `<ellipse cx="${S - 6}" cy="148" rx="8.5" ry="20" transform="rotate(14 ${S - 6} 148)"/>`]);
      mus.push(['forearms', `<path d="M${S - 12},178 Q${S - 4},190 ${S - 12},220 L${S - 22},244 L${S - 28},242 Q${S - 28},210 ${S - 20},180 Z"/>`]);
      mus.push(['abs', `<path d="M99,132 L99,214 Q92,214 89,206 L88,138 Q92,132 99,132 Z"/>`]);
      mus.push(['obliques', `<path d="M86,138 L87,206 Q78,214 ${W + 1},206 Q${W - 4},176 ${S + 14},146 Q${S + 24},136 86,138 Z"/>`]);
      mus.push(['quads', `<path d="M${H + 2},258 Q${H - 4 - T},300 ${H + 6},344 Q${H + 16},350 ${H + 24},344 Q${94 - T / 2},310 90,${268} Q${H + 12},252 ${H + 2},258 Z"/>`]);
      mus.push(['adductors', `<path d="M92,270 Q97,268 98,272 Q98,300 94,320 Q90,300 92,270 Z"/>`]);
      mus.push(['tibialis', `<path d="M${H + 8},360 Q${H + 4},392 ${H + 12},424 L${H + 16},424 Q${H + 18},390 ${H + 15},360 Z"/>`]);
      mus.push(['calves', `<path d="M${H + 18},360 Q${H + 27},380 ${H + 22},410 L${H + 19},410 Q${H + 21},384 ${H + 18},360 Z"/>`]);
    } else {
      mus.push(['traps', `<path d="M100,62 L90,66 Q86,80 ${S + 10},90 Q86,98 92,120 L100,150 Z"/>`]);
      mus.push(['delts', `<path d="M${S + 12},90 Q${S - 8},92 ${S - 10},${128} Q${S},${118} ${S + 14},${110} Q${S + 18},98 ${S + 12},90 Z"/>`]);
      mus.push(['upperback', `<path d="M90,100 Q${S + 18},100 ${S + 16},116 L92,128 Q88,110 90,100 Z"/>`]);
      mus.push(['triceps', `<ellipse cx="${S - 6}" cy="146" rx="9" ry="21" transform="rotate(14 ${S - 6} 146)"/>`]);
      mus.push(['forearms', `<path d="M${S - 12},178 Q${S - 4},190 ${S - 12},220 L${S - 22},244 L${S - 28},242 Q${S - 28},210 ${S - 20},180 Z"/>`]);
      mus.push(['lats', `<path d="M92,132 L${S + 16},120 Q${S + 12},140 ${S + 16},150 Q${W - 6},180 ${W + 2},198 L92,186 Z"/>`]);
      mus.push(['lowerback', `<path d="M99,154 L99,222 L88,222 Q86,200 90,190 L93,160 Z"/>`]);
      mus.push(['glutes', `<path d="M99,222 L99,262 Q86,272 ${H + 4},262 Q${H - 4},240 ${H + 2},226 Q${W - 2},216 ${W + 6},214 L99,222 Z"/>`]);
      mus.push(['hamstrings', `<path d="M${H + 4},272 Q${H - 2 - T},300 ${H + 8},344 L${H + 24},344 Q${95 - T / 2},310 96,272 Q86,276 ${H + 4},272 Z"/>`]);
      mus.push(['calves', `<path d="M${H + 6},354 Q${H - 2},376 ${H + 8},404 Q${H + 14},410 ${H + 18},404 Q${H + 30},380 ${H + 25},354 Q${H + 15},348 ${H + 6},354 Z"/>`]);
    }
    const mirror = (inner) => `<g>${inner}</g><g transform="translate(200,0) scale(-1,1)">${inner}</g>`;
    const baseSvg = mirror(base.join(''));
    const musSvg = mus.map(([id, d]) => `<g class="bm-m" data-m="${id}" tabindex="0" role="button" aria-label="${(MUSCLE_NAMES[id] || id)}">${mirror(d)}</g>`).join('');
    return `<svg viewBox="0 0 200 450" class="bodymap ${view}"><g class="bm-base">${baseSvg}</g>${head}${musSvg}</svg>`;
  }
