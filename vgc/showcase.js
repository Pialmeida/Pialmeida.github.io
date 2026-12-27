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
      opts: [[['Iron Head', 'Sylveon'], ['Protect'], 43], [['Protect'], ['Protect'], 82], [['Protect'], ['Aura Sphere', 'Arcanine-Hisui'], 43]], best: 1, played: 1, sprites: ['sylveon', 'arcanine-hisui', 'golisopod-mega', 'archaludon'],
      turn: [{ use: [0, 'Protect'] }, { use: [3, 'Protect'] }, { use: [2, 'Protect'] }, { use: [1, 'Flare Blitz', 'fire', [[2, 100]], 'block'] }, { say: ['The hit was wasted, and their Tailwind ran out.', 'O golpe foi desperdiçado, e o Tailwind deles acabou.'] }],
      why: [['The bot waits a turn.', 'It expects a big hit from Arcanine. If both protect, that hit is wasted and a turn of their Tailwind runs out.'],
        ['O bot espera um turno.', 'Ele prevê um ataque forte do Arcanine. Se os dois se protegem, o ataque é desperdiçado e o Tailwind deles perde um turno.']] },
    { src: 'ladder_close_set', at: [2, 9],
      us: [['Golisopod', 100], ['Dragapult', 1]], them: [['Primarina', 95, ['boosted Sp. Atk and Sp. Def', 'Sp. Atk e Sp. Def aumentados']]],
      ctx: ['It\'s down to the last Pokémon. Dragapult is barely alive.', 'São os últimos Pokémon. O Dragapult está quase caindo.'],
      opts: [[['Iron Head', 'Primarina'], ['Dragon Darts', 'Primarina'], 42], [['Iron Head', 'Primarina'], ['Curse', 'Primarina'], 88]], best: 1, played: 0, sprites: ['primarina', null, 'golisopod-mega', 'dragapult'],
      turn: [{ use: [3, 'Dragon Darts', 'dragon', [[0, 95]], 'none'] }, { use: [0, 'Hyper Voice', 'water', [[2, 22], [3, 0]]] }, { ko: 3 }, { use: [2, 'Iron Head', 'steel', [[0, 11]]] }, { heal: [0, 17] }, { say: ['Dragapult went down without doing any damage.', 'O Dragapult caiu sem causar dano.'] }],
      why: [['Dragapult will faint this turn either way.', 'Curse uses up the last of Dragapult\'s health, but it drains Primarina every turn from then on.'],
        ['O Dragapult vai cair neste turno de qualquer jeito.', 'Curse gasta o resto da vida do Dragapult, mas passa a drenar o Primarina a cada turno.']] },
    { src: 'ladder_close_set', at: [2, 4],
      us: [['Primarina', 91, ['boosted Sp. Atk and Sp. Def', 'Sp. Atk e Sp. Def aumentados']], ['Gholdengo', 22, ['boosted Sp. Atk', 'Sp. Atk aumentado']]], them: [['Politoed', 100], ['Dragapult', 1]],
      ctx: ['Rain is up. Primarina is already powered up.', 'Está chovendo. O Primarina já está fortalecido.'],
      opts: [[['Calm Mind'], ['Protect'], 58], [['Moonblast', 'Politoed'], ['Protect'], 79], [['Hyper Voice', ['both opponents', 'os dois oponentes']], ['Protect'], 71]], best: 1, played: 0, soft: true, sprites: ['politoed', 'dragapult', 'primarina', 'gholdengo'],
      turn: [{ use: [3, 'Protect'] }, { use: [0, 'Muddy Water', 'water', [[2, 83], [3, 22]]] }, { use: [1, 'Dragon Darts', 'dragon', [[2, 83]], 'none'] }, { use: [2, 'Calm Mind', '', [], 'up'] }, { heal: [2, 89] }, { say: ['Primarina got stronger, but Politoed took no damage.', 'O Primarina ficou mais forte, mas o Politoed não levou dano.'] }],
      why: [['The bot attacks here.', 'The player used Calm Mind to get even stronger. Primarina is already strong enough, so the bot goes for damage.'],
        ['Aqui o bot ataca.', 'O jogador usou Calm Mind para ficar ainda mais forte. O Primarina já está forte o bastante, então o bot busca causar dano.']] },
  ];
  const demo = document.getElementById('demo');
  const tr = v => (Array.isArray(v) ? v[L] : v);
  const act = (name, a) => h('span', {}, `${name}: `, h('b', {}, a[0]), a[1] ? (PT ? ' em ' : ' on ') + tr(a[1]) : '', h('br'));
  function show(i, focus) {
    const t = TURNS[i], team = [t.them[0], t.them[1], ...t.us];
    const ready = PT ? 'Escolha uma jogada para ver o turno.' : 'Pick a move to see the turn play out.';
    const scene = window.VgcBattle(team.map((m, k) => m && [m[0], m[1], t.sprites[k]]), t.turn.map(e => (e.say ? { say: tr(e.say) } : e)));
    const again = h('button', { type: 'button', class: 'dm-again', on: () => run() }, PT ? 'Ver de novo' : 'Watch again');
    const run = () => { again.style.visibility = 'hidden'; scene.play(() => { again.style.visibility = 'visible'; }); };
    again.style.visibility = 'hidden'; scene.reset(ready);
    const boosts = team.filter(m => m && m[2]).map(m => `${m[0]}: ${tr(m[2])}.`).join(' ');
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
      const soft = t.soft ? (PT ? '  Aqui a estimativa pode variar uns 16 pontos se a busca rodar de novo.' : '  Estimates this early can move by about 16 points if the search runs again.') : '';
      const link = h('a', { href: `/vgc/reports/${t.src}.html#g${t.at[0]}t${t.at[1]}` }, PT ? 'Ver este turno no relatório' : 'See this turn in the report');
      why.replaceChildren(h('strong', {}, t.why[L][0]), h('p', {}, t.why[L][1] + soft + ' ', link, '.'),
        h('button', { type: 'button', class: 'dm-next', on: () => show((i + 1) % TURNS.length, true) }, i + 1 < TURNS.length ? (PT ? 'Próximo turno' : 'Next turn') : (PT ? 'Jogar de novo' : 'Play again')));
      title.focus({ preventScroll: true }); run();
      if (matchMedia('(max-width: 820px)').matches) scene.root.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    }
    demo.replaceChildren(h('div', { class: 'dm-top' }, h('span', {}, PT ? 'Percentual = chance estimada de vitória' : 'Percent = estimated chance of winning'), tabs),
      h('div', { class: 'dm-body' }, h('div', { class: 'dm-field' }, scene.root, h('div', { class: 'dm-info' }, h('p', { class: 'dm-ctx' }, `${tr(t.ctx)} ${boosts}`.trim()), again)),
        h('div', { class: 'dm-play' }, title, h('div', { class: 'dm-opts' }, ...opts), why)));
    if (focus) title.focus({ preventScroll: true });
  }
  show(0, false);

  // ---------- Hidden stats. Copied from the stat-point timeline of ladder_close_set (Player 1's Primarina, 87 observations):
  // [game, turn], lowest and highest possible, estimate and its standard deviation, one row per clue. ----------
  const STATS = PT ? ['HP', 'Ataque', 'Defesa', 'At. Esp.', 'Def. Esp.', 'Velocid.'] : ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
  const CLUES = [
    { at: [1, 0], lo: [0, 0, 0, 0, 0, 0], hi: [32, 32, 32, 32, 32, 32], est: [23.8, 1.7, 15, 14.2, 1.9, 9.4], sd: [8.3, 5.7, 10.7, 10.9, 5.7, 8.6],
      t: ['Before the first turn', 'Antes do primeiro turno'], p: ['Anything is possible. The markers show what players usually pick for Primarina.', 'Tudo é possível. Os marcadores mostram o que os jogadores costumam escolher para o Primarina.'] },
    { at: [1, 3], lo: [0, 0, 0, 0, 0, 0], hi: [32, 32, 32, 32, 32, 17], est: [29.7, .7, 11.2, 20.8, 2.3, 1.2], sd: [5, 3.8, 10.5, 11, 5.5, 2.2],
      t: ['It moved last', 'Agiu por último'], p: ['Every other Pokémon went before it, so Primarina can\'t have much Speed.', 'Todos os outros Pokémon agiram antes, então o Primarina não pode ter muita Velocidade.'] },
    { at: [1, 4], lo: [0, 0, 0, 21, 0, 0], hi: [32, 29, 29, 32, 32, 17], est: [30.2, .1, 1.9, 30.9, 1.9, 1], sd: [4.8, .4, 3.1, 2.9, 5.3, 1.9],
      t: ['Its Hyper Voice hit hard', 'O Hyper Voice dele bateu forte'], p: ['That much damage needs a lot of Special Attack: at least 21 of 32.', 'Tanto dano exige muito Ataque Especial: pelo menos 21 de 32.'] },
    { at: [1, 7], lo: [15, 0, 0, 21, 0, 0], hi: [32, 21, 21, 32, 30, 17], est: [32, 0, 1.9, 30.9, 1.1, .1], sd: [0, 0, 3.3, 3, 1.1, .4],
      t: ['It healed a little', 'Recuperou um pouco de vida'], p: ['Leftovers restores a fixed share of HP. The size of the heal, along with the damage it took, shows it has a lot of HP.', 'Leftovers recupera uma parte fixa do HP. O tamanho da cura, junto com o dano recebido, mostra que ele tem muito HP.'] },
    { at: [2, 3], lo: [32, 0, 0, 21, 0, 0], hi: [32, 13, 9, 32, 13, 13], est: [32, 0, .8, 31.9, 1.2, .1], sd: [0, 0, 1, .4, 1.2, .4],
      t: ['HP solved exactly', 'HP descoberto com exatidão'], p: ['Another heal leaves only one possible HP value: the maximum. Points are limited, so the other stats have to be low.', 'Outra cura deixa só um valor possível de HP: o máximo. Os pontos são limitados, então os outros atributos têm que ser baixos.'] },
    { at: [3, 2], lo: [32, 0, 0, 21, 2, 0], hi: [32, 11, 5, 32, 13, 11], est: [32, 0, 0, 31.8, 2.2, 0], sd: [0, 0, 0, .5, .5, 0],
      t: ['The build is clear', 'O treino está claro'], p: ['Max HP and close to max Special Attack: a bulky attacker. The opponent never had to show any of it.', 'HP máximo e Ataque Especial quase no máximo: um atacante resistente. O oponente nunca precisou mostrar nada disso.'] },
  ];
  const ev = document.getElementById('evread');
  if (ev) {
    let k = 0;
    const steps = CLUES.map(() => h('i')), when = h('small'), title = h('h3'), text = h('p'), link = h('p');
    const back = h('button', { type: 'button', class: 'dm-next back', on: () => go(k - 1) }, PT ? 'Voltar' : 'Back'), next = h('button', { type: 'button', class: 'dm-next', on: () => go(k + 1 < CLUES.length ? k + 1 : 0) });
    const rows = STATS.map(n => { const band = h('i'), like = h('s'), tick = h('u'), val = h('b'), el = h('div', { class: 'ev-row' }, h('span', {}, n), h('div', { class: 'ev-track', 'aria-hidden': 'true' }, band, like, tick), val); return { el, band, like, tick, val }; });
    const pos = v => v / 32 * 100;
    function go(to) {
      const c = CLUES[k = to], prev = CLUES[Math.max(0, k - 1)], [g, n] = c.at;
      steps.forEach((s, i) => { s.className = i <= k ? 'done' : ''; });
      when.textContent = !k ? (PT ? 'Primarina do oponente' : 'The opponent\'s Primarina') : PT ? `Pista ${k} de ${CLUES.length - 1} · partida ${g}, turno ${n}` : `Clue ${k} of ${CLUES.length - 1} · game ${g}, turn ${n}`;
      title.textContent = tr(c.t); text.textContent = tr(c.p);
      link.replaceChildren(...(k ? [h('a', { href: `/vgc/reports/ladder_close_set.html#g${g}t${n}` }, PT ? 'Ver este turno no relatório' : 'See this turn in the report')] : []));
      rows.forEach((r, i) => {
        const lo = c.lo[i], hi = c.hi[i]; r.band.style.left = pos(lo) + '%'; r.band.style.right = 100 - pos(hi) + '%'; r.tick.style.left = pos(c.est[i]) + '%';
        r.like.style.left = pos(Math.max(lo, c.est[i] - c.sd[i])) + '%'; r.like.style.right = 100 - pos(Math.min(hi, c.est[i] + c.sd[i])) + '%';
        r.val.textContent = lo === hi ? `= ${lo}` : `${lo}\u2013${hi}`;
        r.el.classList.toggle('moved', k > 0 && (lo !== prev.lo[i] || hi !== prev.hi[i]));
      });
      back.disabled = !k; next.textContent = !k ? (PT ? 'Primeira pista' : 'First clue') : k + 1 < CLUES.length ? (PT ? 'Próxima pista' : 'Next clue') : (PT ? 'Recomeçar' : 'Start over');
    }
    ev.replaceChildren(h('div', { class: 'ev-body' }, h('div', { class: 'ev-clue' }, h('div', { class: 'ev-steps', 'aria-hidden': 'true' }, ...steps), h('div', { 'aria-live': 'polite' }, when, title, text), link, h('div', { class: 'ev-nav' }, back, next)),
      h('div', { class: 'ev-chart' }, ...rows.map(r => r.el), h('p', { class: 'ev-key' }, h('span', {}, PT ? 'Ainda possível' : 'Still possible'), h('span', { class: 'l' }, PT ? 'Faixa provável' : 'Likely range'), h('span', { class: 'e' }, PT ? 'Melhor palpite' : 'Best guess'), h('span', { class: 'x' }, PT ? 'Descartado' : 'Ruled out')))));
    go(0);
  }

  // ---------- Play-out dots: fill in once when they come into view ----------
  const dots = document.getElementById('dots');
  if (!calm && 'IntersectionObserver' in window) {
    dots.classList.add('wait');
    [...dots.children].forEach(row => [...row.children].forEach((d, i) => { d.style.transitionDelay = `${i * 18}ms`; }));
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { dots.classList.remove('wait'); io.disconnect(); } }, { threshold: .4 });
    io.observe(dots);
  }
})();
