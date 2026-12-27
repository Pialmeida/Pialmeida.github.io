// The battle at the top of /vgc/ and /pt/vgc/: game 1 of the public ladder_proven_win report, replayed event by event.
// Every HP value and win chance is copied from that report (tests/e2e/vgc.spec.js compares them turn by turn).
(() => {
  'use strict';
  const root = document.getElementById('battle'); if (!root) return;
  const PT = document.documentElement.lang.startsWith('pt'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const NAME = { 'staraptor-mega': 'Mega Staraptor', 'golisopod-mega': 'Mega Golisopod', 'basculegion-f': 'Basculegion-F', 'arcanine-hisui': 'Arcanine-Hisui' };
  const name = m => NAME[m] || m[0].toUpperCase() + m.slice(1);
  const HUE = { water: '#4a9be8', grass: '#55b04c', fight: '#d8643a', bug: '#9bb32a', fly: '#8fa8ee', rock: '#b89b4e', steel: '#9fb0bd', fire: '#f07a30', fairy: '#ef8fc0', dark: '#6b5a72' };
  // Slots: 0-1 the opponent (left, right), 2-3 the bot. Bot's estimated win chance at the start of each turn; 6-8 are solver-proven.
  const WIN = [44, 5, 38, 36, 50, 100, 100, 100], PROVEN = 6;
  // in: [slot, species] · use: [slot, move, type, [[slot, hp after]], outcome] · hp: [[slot, hp]], why · ko: slot · mega: slot
  const TURNS = [
    [{ use: [0, 'staraptor-mega'], mega: 1 }, { use: [3, 'Muddy Water', 'water', [[0, 50], [1, 70]]] }, { use: [0, 'Tailwind', 'fly', []] }, { use: [1, 'Wood Hammer', 'grass', [[2, 0]]] }, { ko: 2 }, { hp: [[1, 47]], why: 'recoil' }, { hp: [[1, 53]], why: 'heal' }, { in: [2, 'golisopod'] }],
    [{ use: [2, 'golisopod-mega'], mega: 1 }, { use: [3, 'Protect'] }, { use: [0, 'Close Combat', 'fight', [[2, 68]]] }, { use: [1, 'Wood Hammer', 'grass', [[3, 100]], 'block'] }, { use: [2, 'Leech Life', 'bug', [[1, 0]]] }, { hp: [[2, 98]], why: 'heal' }, { ko: 1 }, { hp: [[2, 100]], why: 'heal' }, { in: [1, 'arcanine-hisui'] }],
    [{ use: [0, 'Brave Bird', 'fly', [[3, 26]]] }, { hp: [[0, 25]], why: 'recoil' }, { use: [1, 'Head Smash', 'rock', [[3, 0]]] }, { ko: 3 }, { use: [2, 'Iron Head', 'steel', [[0, 0]]] }, { ko: 0 }, { in: [0, 'sylveon'] }, { in: [3, 'archaludon'] }],
    [{ use: [0, 'Protect'] }, { use: [3, 'Protect'] }, { use: [2, 'Protect'] }, { use: [1, 'Flare Blitz', 'fire', [[2, 100]], 'block'] }],
    [{ use: [1, 'Flare Blitz', 'fire', [[2, 34]]] }, { use: [3, 'Aura Sphere', 'fight', [[1, 40]]] }, { use: [0, 'Hyper Voice', 'fairy', [[2, 16], [3, 59]]] }, { use: [2, 'Iron Head', 'steel', [[0, 0]]] }, { ko: 0 }, { hp: [[1, 46], [3, 65], [2, 22]], why: 'heal' }],
    [{ use: [1, 'Protect'] }, { use: [2, 'Sucker Punch', 'dark', [], 'fail'] }, { use: [3, 'Aura Sphere', 'fight', [[1, 46]], 'block'] }],
    [{ use: [1, 'Protect'] }, { use: [2, 'Sucker Punch', 'dark', [], 'fail'] }, { use: [3, 'Aura Sphere', 'fight', [[1, 46]], 'block'] }],
    [{ use: [1, 'Protect', '', [], 'fail'] }, { use: [2, 'Sucker Punch', 'dark', [], 'fail'] }, { use: [3, 'Aura Sphere', 'fight', [[1, 0]]] }, { ko: 1 }, { end: 1 }],
  ];
  const EVENTS = TURNS.flatMap((t, i) => [{ turn: i + 1 }, ...t]), startOf = n => EVENTS.findIndex(e => e.turn === n);

  // ---------- Stage ----------
  const stage = h('div', 'bt-stage');
  const slots = [0, 1, 2, 3].map(i => {
    const img = h('img'); img.alt = ''; img.width = img.height = 96; img.draggable = false;
    const mon = h('div', `bt-mon s${i}`, img), nm = h('b'), pc = h('span'), bar = h('i'), tag = h('div', 'bt-tag', h('div', '', nm, pc), h('div', 'bt-hp', bar));
    stage.append(mon); return { mon, img, nm, pc, bar, tag, hp: 100, sp: '' };
  });
  stage.append(h('div', 'bt-tags foe', slots[0].tag, slots[1].tag), h('div', 'bt-tags bot', slots[2].tag, slots[3].tag));
  const log = h('p', 'bt-log'), pct = h('b'), fill = h('i'), turnNo = h('span', 'bt-turn');
  const play = h('button', 'bt-play'), jumps = TURNS.map((_, i) => { const b = h('button', '', String(i + 1)); b.type = 'button'; b.setAttribute('aria-label', `${PT ? 'Turno' : 'Turn'} ${i + 1}`); b.addEventListener('click', () => { jump(i + 1); if (on) queue(900); }); return b; });
  play.type = 'button'; play.addEventListener('click', () => { held = on; on ? stop() : start(); });
  root.replaceChildren(stage, log, h('div', 'bt-win', h('div', '', h('span', '', PT ? 'Chance de vitória do bot' : 'Bot\'s win chance'), pct), h('div', 'bt-bar', fill)), h('div', 'bt-ctl', play, turnNo, h('div', 'bt-jumps', ...jumps)));

  // ---------- State ----------
  let at = 0, on = false, held = calm, timer = 0;
  const src = (i, sp) => `/vgc/sprites/${sp}${i > 1 ? '-back' : ''}.png`;
  function setMon(i, sp, hp) { const s = slots[i]; s.sp = sp; s.img.src = src(i, sp); s.nm.textContent = name(sp); s.mon.classList.remove('out'); s.tag.classList.remove('out'); if (hp != null) setHp(i, hp); }
  function setHp(i, hp) { const s = slots[i]; s.hp = hp; s.pc.textContent = hp + '%'; s.bar.style.width = hp + '%'; s.bar.className = hp > 50 ? '' : hp > 20 ? 'mid' : 'low'; }
  function setWin(n) { const w = WIN[n - 1]; fill.style.width = w + '%'; pct.textContent = n >= PROVEN ? (PT ? 'Vitória provada' : 'Proven win') : w + '%'; turnNo.textContent = `${PT ? 'Turno' : 'Turn'} ${n}`; jumps.forEach((b, i) => { if (i === n - 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  const move = (el, frames, ms, extra) => { if (!calm && el.animate) el.animate(frames, { duration: ms, easing: 'ease-out', ...extra }); };
  function shot(from, to, hue) {
    if (calm) return; const a = slots[from].mon, b = slots[to].mon, o = h('i', 'bt-shot'); o.style.background = hue; stage.append(o);
    const c = m => [m.offsetLeft + m.offsetWidth / 2, m.offsetTop + m.offsetHeight * .55], [x, y] = c(a), [u, v] = c(b);
    const an = o.animate([{ transform: `translate(${x}px,${y}px) scale(.5)`, opacity: .9 }, { transform: `translate(${u}px,${v}px) scale(1.1)`, opacity: 1, offset: .75 }, { transform: `translate(${u}px,${v}px) scale(3)`, opacity: 0 }], { duration: 520, easing: 'ease-in' }); an.onfinish = an.oncancel = () => o.remove();
  }
  const who = i => (i > 1 ? '' : PT ? 'O oponente: ' : 'Opponent\'s ') + name(slots[i].sp);
  // Applies one event. Quiet mode (used when jumping) only changes the state.
  function apply(e, quiet) {
    if (e.turn) { setWin(e.turn); log.textContent = e.turn === PROVEN ? (PT ? 'A partir daqui, a vitória do bot está provada.' : 'From here, the bot\'s win is proven.') : `${PT ? 'Turno' : 'Turn'} ${e.turn}`; return; }
    if (e.in) { const [i, sp] = e.in; setMon(i, sp, 100); log.textContent = PT ? `${who(i)} entra em campo.` : `${who(i)} comes in.`; if (!quiet) move(slots[i].mon, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 420); return; }
    if (e.mega) { const [i, sp] = e.use; log.textContent = PT ? `${who(i)} megaevoluiu!` : `${who(i)} Mega Evolved!`; setMon(i, sp); if (!quiet) move(slots[i].img, [{ filter: 'brightness(4) saturate(0)', transform: 'scale(.8)' }, { filter: 'none', transform: 'scale(1)' }], 700); return; }
    if (e.use) {
      const [i, mv, type, hits = [], res] = e.use;
      log.textContent = (PT ? `${who(i)} usou ${mv}!` : `${who(i)} used ${mv}!`) + (res === 'block' ? (PT ? ' Foi bloqueado.' : ' It was blocked.') : res === 'fail' ? (PT ? ' Falhou.' : ' It failed.') : '');
      if (!quiet) {
        const d = i > 1 ? 1 : -1;
        if (mv === 'Protect' && !res) { slots[i].mon.classList.add('shield'); setTimeout(() => slots[i].mon.classList.remove('shield'), 900); }
        else move(slots[i].mon, [{ transform: 'none' }, { transform: `translate(${d * 14}px, ${d * -8}px)` }, { transform: 'none' }], 420);
        for (const [t, hp] of hits) { shot(i, t, HUE[type]); if (hp < slots[t].hp) move(slots[t].img, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-6px)', opacity: .25 }, { transform: 'translateX(6px)', opacity: 1 }, { transform: 'translateX(-4px)', opacity: .25 }, { transform: 'none', opacity: 1 }], 460, { delay: calm ? 0 : 380 }); }
      }
      hits.forEach(([t, hp]) => setHp(t, hp)); return;
    }
    if (e.hp) { e.hp.forEach(([i, v]) => setHp(i, v)); log.textContent = e.hp.length > 1 ? (PT ? 'O campo recupera um pouco de vida de todos.' : 'The terrain heals everyone a little.') : e.why === 'recoil' ? (PT ? `${who(e.hp[0][0])} se feriu com o próprio golpe.` : `${who(e.hp[0][0])} was hurt by recoil.`) : (PT ? `${who(e.hp[0][0])} recuperou vida.` : `${who(e.hp[0][0])} healed.`); return; }
    if (e.ko != null) { const s = slots[e.ko]; log.textContent = PT ? `${who(e.ko)} desmaiou!` : `${who(e.ko)} fainted!`; s.mon.classList.add('out'); s.tag.classList.add('out'); if (!quiet) move(s.mon, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(30%)', opacity: 0 }], 500); return; }
    log.textContent = PT ? 'RNADy-Bot vence a partida!' : 'RNADy-Bot wins the game!';
  }
  function jump(n) {
    clearTimeout(timer); stage.querySelectorAll('.bt-shot').forEach(o => o.remove()); stage.classList.add('snap');
    setMon(0, 'staraptor', 100); setMon(1, 'rillaboom', 100); setMon(2, 'pelipper', 100); setMon(3, 'basculegion-f', 100);
    const end = startOf(n); for (let i = 0; i <= end; i++) apply(EVENTS[i], true);
    at = end + 1; void stage.offsetWidth; stage.classList.remove('snap'); paint();
  }
  function paint() { play.textContent = on ? (PT ? 'Pausar' : 'Pause') : at >= EVENTS.length ? (PT ? 'Rever' : 'Replay') : PT ? 'Assistir' : 'Play'; }
  function queue(ms) { clearTimeout(timer); timer = setTimeout(tick, ms); }
  function tick() { if (!on) return; const e = EVENTS[at++]; apply(e); if (at >= EVENTS.length) { held = true; return stop(); } queue(e.turn ? 1000 : e.use && !e.mega ? 1450 : 1150); }
  function start() { if (at >= EVENTS.length) jump(1); on = true; paint(); queue(700); }
  function stop() { on = false; clearTimeout(timer); paint(); }
  jump(1);
  // Plays by itself while on screen, unless the visitor paused it or prefers reduced motion.
  let seen = false; const auto = () => { const go = seen && !document.hidden; if (go && !on && !held) start(); else if (!go && on) stop(); };
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es.at(-1).isIntersecting; auto(); }, { threshold: .4 }).observe(stage);
  document.addEventListener('visibilitychange', auto);
})();
