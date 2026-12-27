// The RNADy-Bot showcase (/vgc/, /pt/vgc/): the ladder-climb chart (from /vgc/data/ladder.json), the "your move" demo
// (three turns copied from the public sample reports) and the play-out dots. Vanilla JS, language from <html lang>.
(() => {
  'use strict';
  const PT = document.documentElement.lang.startsWith('pt'), L = PT ? 1 : 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k === 'on') e.addEventListener('click', v); else e.setAttribute(k, v); }
    e.append(...kids.filter(k => k != null)); return e;
  };
  const s = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

  // ---------- Ladder climb: one point per day (US Eastern), median line over the day's range ----------
  const FORMAT = 'gen9championsvgc2026regmdbo3', DAY = 864e5, ET = 5 * 36e5;
  const MONTHS = PT ? ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const label = d => { const x = new Date(d * DAY), m = MONTHS[x.getUTCMonth()], n = x.getUTCDate(); return PT ? `${n} ${m}` : `${m} ${n}`; };
  function daily(points) {
    const by = new Map();
    for (const [t, r] of points) { const d = Math.floor((Date.parse(t + ':00Z') - ET) / DAY); if (!by.has(d)) by.set(d, []); by.get(d).push(r); }
    return [...by].sort((a, b) => a[0] - b[0]).map(([d, v]) => { v.sort((a, b) => a - b); const n = v.length; return { d, n, lo: v[0], hi: v[n - 1], mid: Math.round((v[(n - 1) >> 1] + v[n >> 1]) / 2) }; });
  }
  function climb(root, f) {
    const days = daily(f.series.points), W = Math.max(280, root.clientWidth), H = W < 560 ? 260 : 340, m = { l: 42, r: 14, t: 30, b: 28 };
    const lo = 1000, hi = 1700, first = days[0].d, last = days.at(-1).d;
    const X = d => m.l + (d - first) / Math.max(1, last - first) * (W - m.l - m.r), Y = r => H - m.b - (r - lo) / (hi - lo) * (H - m.t - m.b);
    const pk = days.reduce((a, b) => (b.hi > a.hi ? b : a)), cut = f.bars.top100;
    const desc = PT ? `Rating por dia de ${label(first)} a ${label(last)}: pico de ${pk.hi} em ${label(pk.d)}. Mediana do último dia: ${days.at(-1).mid}.` : `Rating by day from ${label(first)} to ${label(last)}: peak ${pk.hi} on ${label(pk.d)}. Middle rating on the last day: ${days.at(-1).mid}.`;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': desc });
    for (let r = lo; r <= hi; r += W < 560 ? 200 : 100) svg.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(r), y2: Y(r), class: 'cl-grid' }), s('text', { x: m.l - 8, y: Y(r) + 4, 'text-anchor': 'end', class: 'cl-tick' }, r));
    const step = Math.ceil(days.length / (W < 560 ? 4 : 8));
    for (let d = first; d <= last; d += step) svg.append(s('text', { x: X(d), y: H - 6, 'text-anchor': d === first ? 'start' : 'middle', class: 'cl-tick' }, label(d)));
    const g = s('g', { class: 'cl-reveal' });
    g.append(s('polygon', { class: 'cl-band', points: [...days.map(p => `${X(p.d)},${Y(p.hi)}`), ...[...days].reverse().map(p => `${X(p.d)},${Y(p.lo)}`)].join(' ') }),
      s('polyline', { class: 'cl-line', points: days.map(p => `${X(p.d)},${Y(p.mid)}`).join(' ') }));
    svg.append(g, s('line', { x1: m.l, x2: W - m.r, y1: Y(cut), y2: Y(cut), class: 'cl-cut' }), s('text', { x: m.l + 6, y: Y(cut) - 7, class: 'cl-tick' }, PT ? `Corte do top 100: ${cut}` : `Top 100 cutoff: ${cut}`));
    const p = s('g', { class: 'cl-pop' }), right = X(pk.d) < W / 2;
    p.append(s('circle', { cx: X(pk.d), cy: Y(pk.hi), r: 7, class: 'cl-peak' }), s('text', { x: X(pk.d) + (right ? 14 : -14), y: Y(pk.hi) + 1, 'text-anchor': right ? 'start' : 'end', class: 'cl-plab' }, PT ? `Pico: ${pk.hi}` : `Peak: ${pk.hi}`));
    const cross = s('line', { y1: m.t, y2: H - m.b, class: 'cl-cross', visibility: 'hidden' }), dot = s('circle', { r: 5, class: 'cl-dot', visibility: 'hidden' });
    svg.append(p, cross, dot);
    const tip = h('div', { class: 'cl-tip', hidden: '' });
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', e => {
      const x = e.clientX - svg.getBoundingClientRect().left, q = days.reduce((a, b) => (Math.abs(X(b.d) - x) < Math.abs(X(a.d) - x) ? b : a));
      for (const [k, v] of [['x1', X(q.d)], ['x2', X(q.d)], ['visibility', 'visible']]) cross.setAttribute(k, v);
      for (const [k, v] of [['cx', X(q.d)], ['cy', Y(q.mid)], ['visibility', 'visible']]) dot.setAttribute(k, v);
      tip.replaceChildren(h('b', {}, label(q.d)), PT ? `Mediana ${q.mid} (${q.lo} a ${q.hi})` : `Middle ${q.mid} (${q.lo} to ${q.hi})`, h('br'), PT ? `${q.n} séries` : `${q.n} sets`);
      tip.hidden = false; tip.style.left = Math.min(Math.max(0, X(q.d) + 12), W - tip.offsetWidth) + 'px';
      if (X(q.d) + 12 + tip.offsetWidth > W) tip.style.left = Math.max(0, X(q.d) - 12 - tip.offsetWidth) + 'px';
    });
    svg.addEventListener('pointerleave', hide);
    root.replaceChildren(svg, tip);
  }
  const root = document.getElementById('climb');
  fetch('/vgc/data/ladder.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    const f = d.formats.find(x => x.id === FORMAT); let w = root.clientWidth; climb(root, f);
    new ResizeObserver(() => { if (Math.abs(root.clientWidth - w) > 1) { w = root.clientWidth; root.classList.add('still'); climb(root, f); } }).observe(root);
  }).catch(() => root.replaceChildren(h('p', {}, PT ? 'Não foi possível carregar o gráfico.' : 'The chart could not be loaded.')));

  // ---------- Your move. Numbers, positions and the played move are copied from the reports named in `src`. ----------
  const TURNS = [
    { src: 'ladder_proven_win', at: [1, 4],
      us: [['Golisopod', 100], ['Archaludon', 100]], them: [['Sylveon', 100], ['Arcanine-Hisui', 100]],
      ctx: ['Rain is up. They have Tailwind, so their Pokémon are faster for a few turns.', 'Está chovendo. Eles têm Tailwind, então os Pokémon deles ficam mais rápidos por alguns turnos.'],
      opts: [[['Iron Head', 'Sylveon'], ['Protect'], 43], [['Protect'], ['Protect'], 82], [['Protect'], ['Aura Sphere', 'Arcanine-Hisui'], 43]], best: 1, played: 1,
      why: [['Sometimes the best move is to wait.', 'The bot expects a big hit from Arcanine. If both protect, that hit is wasted and a turn of their Tailwind runs out.'],
        ['Às vezes a melhor jogada é esperar.', 'O bot espera um ataque forte do Arcanine. Se os dois se protegem, o ataque é desperdiçado e o Tailwind deles perde um turno.']] },
    { src: 'ladder_close_set', at: [2, 9],
      us: [['Golisopod', 100], ['Dragapult', 1]], them: [['Primarina', 95, ['boosted Sp. Atk and Sp. Def', 'Sp. Atk e Sp. Def aumentados']]],
      ctx: ['It\'s down to the last Pokémon. Dragapult is barely alive.', 'São os últimos Pokémon. O Dragapult está quase caindo.'],
      opts: [[['Iron Head', 'Primarina'], ['Dragon Darts', 'Primarina'], 42], [['Iron Head', 'Primarina'], ['Curse', 'Primarina'], 88]], best: 1, played: 0,
      why: [['Dragapult is going down anyway, so make it count.', 'Curse uses up the last of Dragapult\'s health, but it drains Primarina every turn from then on.'],
        ['O Dragapult vai cair de qualquer jeito, então vale aproveitar.', 'Curse gasta o resto da vida do Dragapult, mas passa a drenar o Primarina a cada turno.']] },
    { src: 'ladder_close_set', at: [2, 4],
      us: [['Primarina', 91, ['boosted Sp. Atk and Sp. Def', 'Sp. Atk e Sp. Def aumentados']], ['Gholdengo', 22, ['boosted Sp. Atk', 'Sp. Atk aumentado']]], them: [['Politoed', 100], ['Dragapult', 1]],
      ctx: ['Rain is up. Primarina is already powered up.', 'Está chovendo. O Primarina já está fortalecido.'],
      opts: [[['Calm Mind'], ['Protect'], 58], [['Moonblast', 'Politoed'], ['Protect'], 79], [['Hyper Voice', ['both opponents', 'os dois oponentes']], ['Protect'], 71]], best: 1, played: 0, soft: true,
      why: [['Time to attack, not to power up again.', 'The player used Calm Mind to get even stronger. The bot would rather attack now.'],
        ['Hora de atacar, não de se fortalecer de novo.', 'O jogador usou Calm Mind para ficar ainda mais forte. O bot prefere atacar agora.']] },
  ];
  const demo = document.getElementById('demo');
  const tr = v => (Array.isArray(v) ? v[L] : v);
  const act = (name, a) => h('span', {}, `${name}: `, h('b', {}, a[0]), a[1] ? (PT ? ' em ' : ' on ') + tr(a[1]) : '', h('br'));
  const mon = (m, side) => h('div', { class: `dm-mon ${side}` }, h('strong', {}, m[0]), h('div', { class: 'dm-hp', 'aria-hidden': 'true' }, h('i', { style: `width:${m[1]}%` })), h('small', {}, `${m[1]}% HP`), m[2] ? h('small', {}, tr(m[2])) : null);
  function show(i, focus) {
    const t = TURNS[i];
    const tabs = h('div', { class: 'dm-tabs', role: 'group', 'aria-label': PT ? 'Escolha um turno' : 'Choose a turn' }, ...TURNS.map((_, j) => h('button', { type: 'button', 'aria-pressed': String(j === i), 'aria-label': PT ? `Turno ${j + 1}` : `Turn ${j + 1}`, on: () => show(j, true) }, String(j + 1))));
    const title = h('h3', { tabindex: '-1' }, PT ? 'O que você faria?' : 'What would you do?'), why = h('div', { class: 'dm-why', 'aria-live': 'polite' });
    const opts = t.opts.map((o, k) => h('button', { type: 'button', class: 'dm-opt', on: () => pick(k) }, h('span', {}, act(t.us[0][0], o[0]), act(t.us[1][0], o[1]))));
    function pick(k) {
      opts.forEach((b, j) => {
        const pc = t.opts[j][2], bar = h('i'); b.disabled = true; if (j === t.best) b.classList.add('best');
        const tags = [j === t.best && h('span', { class: 'bot' }, PT ? 'Escolha do bot' : "Bot's pick"), j === k && h('span', { class: 'you' }, PT ? 'Sua escolha' : 'Your pick'), j === t.played && h('span', {}, PT ? 'Jogado na partida' : 'Played in the game')].filter(Boolean);
        b.append(h('span', { class: 'pc' }, `${pc}%`), h('span', { class: 'bar', 'aria-hidden': 'true' }, bar)); if (tags.length) b.append(h('span', { class: 'dm-tags' }, ...tags));
        requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = pc + '%'; }));
      });
      title.textContent = k === t.best ? (PT ? 'Você e o bot concordam' : 'You and the bot agree') : (PT ? 'O bot faria diferente' : 'The bot would do something else');
      const soft = t.soft ? (PT ? ' Aqui a estimativa pode variar uns 16 pontos se a busca rodar de novo, então é uma dica, não um veredito.' : ' Estimates this early can move by about 16 points if the search runs again, so it\'s a hint, not a verdict.') : '';
      const link = h('a', { href: `/vgc/reports/${t.src}.html#g${t.at[0]}t${t.at[1]}` }, PT ? 'Ver este turno no relatório' : 'See this turn in the report');
      why.replaceChildren(h('strong', {}, t.why[L][0]), h('p', {}, t.why[L][1] + soft + ' ', link, '.'),
        h('button', { type: 'button', class: 'dm-next', on: () => show((i + 1) % TURNS.length, true) }, i + 1 < TURNS.length ? (PT ? 'Próximo turno' : 'Next turn') : (PT ? 'Jogar de novo' : 'Play again')));
      title.focus({ preventScroll: true });
    }
    demo.replaceChildren(h('div', { class: 'dm-top' }, h('span', {}, PT ? 'Percentual = chance estimada de vitória' : 'Percent = estimated chance of winning'), tabs),
      h('div', { class: 'dm-body' }, h('div', { class: 'dm-field' }, h('p', { class: 'dm-side' }, PT ? 'Oponente' : 'Opponent'), h('div', { class: 'dm-mons' }, ...t.them.map(m => mon(m, 't'))), h('p', { class: 'dm-side' }, PT ? 'Você' : 'You'), h('div', { class: 'dm-mons' }, ...t.us.map(m => mon(m, 'u'))), h('p', { class: 'dm-ctx' }, tr(t.ctx))),
        h('div', { class: 'dm-play' }, title, h('div', { class: 'dm-opts' }, ...opts), why)));
    if (focus) title.focus({ preventScroll: true });
  }
  show(0, false);

  // ---------- Play-out dots: fill in once when they come into view ----------
  const dots = document.getElementById('dots');
  if (!calm && 'IntersectionObserver' in window) {
    dots.classList.add('wait');
    [...dots.children].forEach(row => [...row.children].forEach((d, i) => { d.style.transitionDelay = `${i * 18}ms`; }));
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { dots.classList.remove('wait'); io.disconnect(); } }, { threshold: .4 });
    io.observe(dots);
  }
})();
