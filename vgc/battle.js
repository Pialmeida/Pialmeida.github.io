// The 2D battle scene in the "your move" demo on /vgc/ and /pt/vgc/. It draws a board and plays one turn's events.
// Slots: 0-1 the opponent (left, right), 2-3 the visitor's side. The turns themselves live in showcase.js.
window.VgcBattle = (() => {
  'use strict';
  const PT = document.documentElement.lang.startsWith('pt'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const HUE = { water: '#4a9be8', fight: '#d8643a', steel: '#9fb0bd', fire: '#f07a30', dragon: '#7a62d6' };
  const RESULT = { block: PT ? ' Foi bloqueado.' : ' It was blocked.', fail: PT ? ' Falhou.' : ' It failed.', none: PT ? ' Não teve efeito.' : ' It had no effect.', up: PT ? ' Ficou mais forte.' : ' It got stronger.' };
  // board: four entries of [name, hp, sprite] or null. events, in order:
  // { use: [slot, move, type, [[slot, hp after]], result] } · { heal: [slot, hp] } · { ko: slot } · { say: text }
  return function battle(board, events) {
    const stage = h('div', 'bt-stage'), log = h('p', 'bt-log'), root = h('div', 'bt', stage, log);
    log.setAttribute('aria-live', 'polite');
    const slots = board.map((m, i) => {
      if (!m) return null;
      const img = h('img'); img.alt = ''; img.width = img.height = 96; img.draggable = false; img.src = `/vgc/sprites/${m[2]}${i > 1 ? '-back' : ''}.png`;
      const mon = h('div', `bt-mon s${i}`, img), pc = h('span'), bar = h('i'), tag = h('div', 'bt-tag', h('div', '', h('b', '', m[0]), pc), h('div', 'bt-hp', bar));
      stage.append(mon); return { mon, img, pc, bar, tag, hp: m[1] };
    });
    const tags = (a, b, cls) => h('div', `bt-tags ${cls}`, ...[a, b].filter(Boolean).map(s => s.tag));
    stage.append(tags(slots[0], slots[1], 'foe'), tags(slots[2], slots[3], 'you'));
    let timer = 0;
    const who = i => (i > 1 ? board[i][0] : PT ? `${board[i][0]} do oponente` : `Opponent's ${board[i][0]}`);
    const setHp = (i, hp) => { const s = slots[i]; s.hp = hp; s.pc.textContent = hp + '%'; s.bar.style.width = hp + '%'; s.bar.className = hp > 50 ? '' : hp > 20 ? 'mid' : 'low'; };
    const move = (el, frames, ms, extra) => { if (!calm && el.animate) el.animate(frames, { duration: ms, easing: 'ease-out', ...extra }); };
    function shot(from, to, hue) {
      if (calm) return; const a = slots[from].mon, b = slots[to].mon, o = h('i', 'bt-shot'); o.style.background = hue; stage.append(o);
      const c = m => [m.offsetLeft + m.offsetWidth / 2, m.offsetTop + m.offsetHeight * .55], [x, y] = c(a), [u, v] = c(b);
      const an = o.animate([{ transform: `translate(${x}px,${y}px) scale(.5)`, opacity: .9 }, { transform: `translate(${u}px,${v}px) scale(1.1)`, opacity: 1, offset: .75 }, { transform: `translate(${u}px,${v}px) scale(3)`, opacity: 0 }], { duration: 520, easing: 'ease-in' }); an.onfinish = an.oncancel = () => o.remove();
    }
    function apply(e) {
      if (e.say) { log.textContent = e.say; return; }
      if (e.heal) { setHp(...e.heal); log.textContent = PT ? `${who(e.heal[0])} recuperou um pouco de vida.` : `${who(e.heal[0])} healed a little.`; return; }
      if (e.ko != null) { const s = slots[e.ko]; log.textContent = PT ? `${who(e.ko)} desmaiou!` : `${who(e.ko)} fainted!`; s.mon.classList.add('out'); s.tag.classList.add('out'); move(s.mon, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(30%)', opacity: 0 }], 500); return; }
      const [i, name, type, hits = [], res] = e.use, d = i > 1 ? 1 : -1;
      log.textContent = (PT ? `${who(i)} usou ${name}!` : `${who(i)} used ${name}!`) + (RESULT[res] || '');
      if (name === 'Protect') slots[i].mon.classList.add('shield');
      else if (res === 'up') move(slots[i].img, [{ filter: 'none', transform: 'none' }, { filter: 'brightness(1.7)', transform: 'scale(1.1)' }, { filter: 'none', transform: 'none' }], 900);
      else move(slots[i].mon, [{ transform: 'none' }, { transform: `translate(${d * 14}px, ${d * -8}px)` }, { transform: 'none' }], 420);
      for (const [t, hp] of hits) {
        shot(i, t, HUE[type]);
        if (hp < slots[t].hp) move(slots[t].img, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-6px)', opacity: .25 }, { transform: 'translateX(6px)', opacity: 1 }, { transform: 'translateX(-4px)', opacity: .25 }, { transform: 'none', opacity: 1 }], 460, { delay: 380 });
        setHp(t, hp);
      }
    }
    function reset(text) {
      clearTimeout(timer); stage.querySelectorAll('.bt-shot').forEach(o => o.remove());
      slots.forEach((s, i) => { if (s) { s.mon.classList.remove('out', 'shield'); s.tag.classList.remove('out'); setHp(i, board[i][1]); } }); log.textContent = text;
    }
    // Plays the turn once from the start; `done` runs after the last event. Stops by itself if the scene leaves the page.
    function play(done) {
      reset(PT ? 'O que aconteceu na partida real:' : 'What happened in the real game:'); let k = 0;
      const step = () => { if (!root.isConnected) return; apply(events[k++]); if (k < events.length) timer = setTimeout(step, 1500); else done(); };
      timer = setTimeout(step, 1200);
    }
    return { root, reset, play };
  };
})();
