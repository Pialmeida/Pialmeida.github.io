// The smoke-lineup pages (/smokes/, /pt/smokes/): the throw demo and the picture/depth slider.
// Data: /assets/smokes/lineups.json (exported by the cs-lineups project), the four in-game-confirmed Mid-window lineups
// on Mirage. Each has its flight path and, for several aiming errors, simulated throws (landing spot + window blocked or not).
// The puff on the map is drawn for illustration; its size is not to scale. The three camera views are in smoke-views.js.
// UI strings live in data-* attributes.
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cmp = document.querySelector('.sm-cmp');
  if (cmp) cmp.querySelector('.sm-range').addEventListener('input', e => cmp.style.setProperty('--x', e.target.value + '%'));
  const how = document.getElementById('how'), openHow = () => { if (how && location.hash === '#how') how.open = true; };
  addEventListener('hashchange', openHow); openHow();

  const root = document.querySelector('[data-smoke-demo]');
  if (!root) return;
  const q = r => root.querySelector(`[data-role="${r}"]`), t = root.dataset;
  const canvas = root.querySelector('.smoke-map'), slider = q('error');
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  let data = null, plan = null, sel = 0, raf = 0, views = null, shot = null, onScreen = false;
  const cams = ['mine', 'front', 'theirs'].map(q);

  // A soft cloud, always the same shape for the same seed.
  function puff(ctx, x, y, r, grow, seed, color) {
    for (let i = 0; i < 22; i++) {
      const a = i * 2.399 + seed, d = Math.sqrt(i / 22) * r * .72 * grow, s = r * (.34 + .2 * Math.abs(Math.sin(i * 7.1 + seed))) * grow, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const g = ctx.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, `rgba(${color},.42)`); g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // The flight up to `f` (0 to 1): the line behind the grenade, the stand spot and the grenade itself.
  function flight(ctx, lu, s, u, f, line, ink) {
    const last = f * (lu.path.length - 1), n = Math.floor(last);
    ctx.strokeStyle = line; ctx.lineWidth = 3 * u; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(lu.stand[0] * s, lu.stand[1] * s);
    for (let i = 0; i <= n; i++) ctx.lineTo(lu.path[i][0] * s, lu.path[i][1] * s);
    ctx.stroke();
    ctx.fillStyle = line; ctx.strokeStyle = ink; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.rect(lu.stand[0] * s - 7 * u, lu.stand[1] * s - 7 * u, 14 * u, 14 * u); ctx.fill(); ctx.stroke();
    if (f < 1) { const [x, y] = lu.path[n]; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x * s, y * s, 6 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }

  // ---------- Demo. `f`: flight progress, `g`: smoke growth, `d`: share of the simulated throws shown. ----------
  function draw(f = 1, g = 1, d = 1, time = 3) {
    if (!plan) return;
    if (shot) views.draw(cams, shot, f, g, time);
    const ctx = canvas.getContext('2d'), lu = data.lineups[sel], err = String(data.error_px[+slider.value]), nz = lu.noise[err];
    const s = canvas.width / data.width, u = canvas.width / 620, [wx, wy] = data.window;
    const ok = css('--accent'), miss = css('--warm'), ink = css('--text');
    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#0c1220'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(plan, 0, 0, canvas.width, canvas.height);
    data.lineups.forEach((o, i) => { if (i !== sel) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(o.stand[0] * s - 4 * u, o.stand[1] * s - 4 * u, 8 * u, 8 * u); } });
    flight(ctx, lu, s, u, f, '#3fc1c3', '#fff');
    if (g > 0) puff(ctx, lu.rest[0] * s, lu.rest[1] * s, 44 * s, g, sel, '232,236,240');
    ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = 2.5 * u; ctx.setLineDash([6 * u, 4 * u]); ctx.beginPath(); ctx.arc(wx * s, wy * s, 40 * s, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    if (d > 0) {
      // Misses land only a few feet from hits, so the landing area is enlarged in a corner of the map.
      const half = 12, [cx, cy] = lu.rest, box = Math.round(canvas.height * .56), pad = 12 * u, bx = canvas.width - box - pad, by = canvas.height - box - pad, z = box / (2 * half);
      ctx.save(); ctx.fillStyle = css('--surface'); ctx.fillRect(bx, by, box, box); ctx.beginPath(); ctx.rect(bx, by, box, box); ctx.clip();
      nz.pts.slice(0, Math.ceil(nz.pts.length * d)).forEach(([x, y], i) => { ctx.fillStyle = nz.ok[i] ? ok : miss; ctx.globalAlpha = .85; ctx.beginPath(); ctx.arc(bx + (x - cx + half) * z, by + (y - cy + half) * z, 4 * u, 0, Math.PI * 2); ctx.fill(); });
      ctx.restore(); ctx.strokeStyle = '#ffd35c'; ctx.lineWidth = 2 * u; ctx.strokeRect(bx, by, box, box);
      ctx.fillStyle = ink; ctx.font = `600 ${13 * u}px Inter, sans-serif`; ctx.fillText(t.zoom, bx + 8 * u, by + 18 * u, box - 16 * u);
    }
    q('error-out').textContent = err === '0' ? t.exact : `${err} px`; q('p-out').textContent = `${Math.round(nz.p * 100)}%`;
  }
  function run() {
    cancelAnimationFrame(raf); if (calm) return draw();
    const fly = 1300 + data.lineups[sel].flight * 260; let t0 = 0, before = 0;
    // After the landing the smoke keeps moving for a while, only when it is on screen.
    const step = now => {
      t0 = t0 || now; const e = now - t0; if (before && e > fly && views) views.pace(now - before); before = now;
      if (onScreen || e < fly + 2200) draw(Math.min(1, e / fly), e < fly ? 0 : 1 - Math.exp((fly - e) / 480), Math.min(1, Math.max(0, (e - fly - 900) / 900)), e / 1000);
      if (e < fly + 20000) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function select(i, go = true) {
    sel = i; [...q('picks').children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    const lu = data.lineups[i], view = q('view'); view.alt = `${t.viewAlt} ${i + 1}`;
    const tech = t[`tech${lu.id}`] || lu.technique; q('caption').textContent = `${tech[0].toUpperCase()}${tech.slice(1)}. ${t.aimAt} ${t[`mark${lu.id}`] || lu.landmark}.`;
    cancelAnimationFrame(raf); shot = null; for (const c of cams) c.width = c.width;
    if (!views) { view.src = `/assets/smokes/${lu.image}`; if (go) run(); else draw(); return; }
    view.src = views.image(lu.id); q('zoom').style.backgroundImage = `url("${view.src}")`;
    views.prepare(lu.id).then(p => { if (sel !== i) return; shot = p; if (go) run(); else if (calm) draw(); else draw(0, 0, 0); }, () => { if (sel === i) draw(); });
  }

  Promise.all([fetch('/assets/smokes/lineups.json').then(r => r.json()), window.SmokeViews().catch(() => null)]).then(([d, v]) => {
    views = v;
    data = d; canvas.width = d.width; canvas.height = d.height; slider.max = String(d.error_px.length - 1);
    d.lineups.forEach((lu, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'smoke-pick'; b.textContent = t[`area${lu.id}`] || lu.area.replace(/([a-z])([A-Z])/g, '$1 $2'); b.addEventListener('click', () => select(i)); q('picks').append(b); });
    plan = new Image();
    plan.onload = () => {
      select(0, false); let started = calm;
      new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; if (onScreen && !started) { started = true; select(sel); } }, { threshold: .4 }).observe(q('views'));
    };
    plan.src = `/assets/smokes/${d.plan}`;
  });
  slider.addEventListener('input', () => { cancelAnimationFrame(raf); draw(); });
  q('again').addEventListener('click', () => { run(); if (matchMedia('(max-width: 900px)').matches) q('views').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); });
  addEventListener('resize', () => { if (calm && data && plan) draw(); });
  new MutationObserver(() => { if (data && plan) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
