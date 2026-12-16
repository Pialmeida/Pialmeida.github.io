// Interactive demo on the smoke-lineup pages (/smokes/, /pt/smokes/). Data comes from
// /assets/smokes/lineups.json (exported by the cs-lineups project): the four in-game-confirmed
// Mid-window lineups on Mirage, each with its flight path and, for several crosshair errors,
// simulated throws with realistic noise (landing spot + whether the window was fully blocked).
// UI strings live in data-* attributes on the demo root so the script is language-neutral.
(() => {
  const root = document.querySelector('[data-smoke-demo]');
  if (!root) return;
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const buttons = root.querySelector('[data-role="picks"]');
  const slider = root.querySelector('[data-role="error"]');
  const errOut = root.querySelector('[data-role="error-out"]');
  const pOut = root.querySelector('[data-role="p-out"]');
  const view = root.querySelector('[data-role="view"]');
  const caption = root.querySelector('[data-role="caption"]');
  const t = root.dataset;

  let data = null, plan = null, sel = 0;

  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function draw() {
    if (!data || !plan) return;
    const lu = data.lineups[sel];
    const err = String(data.error_px[+slider.value]);
    const nz = lu.noise[err];
    const s = canvas.width / data.width;
    const u = canvas.width / 480; // stroke/dot scale: the canvas is shown about 480 px wide
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(plan, 0, 0, canvas.width, canvas.height);
    const ok = css('--accent') || '#2a9d8f', miss = css('--warm') || '#e76f51', ink = css('--text') || '#111';

    // window (the target)
    const [wx, wy] = data.window;
    ctx.strokeStyle = ink; ctx.lineWidth = 2 * u; ctx.setLineDash([5 * u, 4 * u]);
    ctx.beginPath(); ctx.arc(wx * s, wy * s, 40 * s, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);

    // other lineups' stand spots, faint
    data.lineups.forEach((o, i) => {
      if (i === sel) return;
      ctx.fillStyle = ink; ctx.globalAlpha = 0.35;
      ctx.fillRect(o.stand[0] * s - 5 * u, o.stand[1] * s - 5 * u, 10 * u, 10 * u);
      ctx.globalAlpha = 1;
    });

    // flight path
    ctx.strokeStyle = ok; ctx.lineWidth = 3 * u;
    ctx.beginPath();
    lu.path.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
    ctx.stroke();

    // simulated landings, small on the map...
    nz.pts.forEach(([x, y], i) => {
      ctx.fillStyle = nz.ok[i] ? ok : miss;
      ctx.beginPath(); ctx.arc(x * s, y * s, 2.5 * u, 0, Math.PI * 2); ctx.fill();
    });

    // ...and in a zoomed inset of the landing area (misses land only a few feet from hits)
    const half = 9, box = Math.round(canvas.width * 0.34), pad = 8 * u;
    const bx = canvas.width - box - pad, by = canvas.height - box - pad, z = box / (2 * half);
    const sx = (wx - half) * (plan.width / data.width), sy = (wy - half) * (plan.height / data.height);
    ctx.save();
    ctx.fillStyle = css('--bg-alt') || '#eee';
    ctx.fillRect(bx, by, box, box);
    ctx.beginPath(); ctx.rect(bx, by, box, box); ctx.clip();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(plan, sx, sy, 2 * half * (plan.width / data.width), 2 * half * (plan.height / data.height), bx, by, box, box);
    nz.pts.forEach(([x, y], i) => {
      ctx.fillStyle = nz.ok[i] ? ok : miss; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(bx + (x - wx + half) * z, by + (y - wy + half) * z, 3.5 * u, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5 * u; ctx.strokeRect(bx, by, box, box);
    ctx.fillStyle = ink; ctx.font = `${11 * u}px Inter, sans-serif`;
    ctx.fillText(t.zoom || 'Landing area, zoomed', bx + 6 * u, by + 15 * u);

    // stand spot
    ctx.fillStyle = ok; ctx.strokeStyle = ink; ctx.lineWidth = 2 * u;
    ctx.fillRect(lu.stand[0] * s - 7 * u, lu.stand[1] * s - 7 * u, 14 * u, 14 * u);
    ctx.strokeRect(lu.stand[0] * s - 7 * u, lu.stand[1] * s - 7 * u, 14 * u, 14 * u);

    errOut.textContent = err === '0' ? t.exact : `${err} px`;
    pOut.textContent = `${Math.round(nz.p * 100)}%`;
  }

  function select(i) {
    sel = i;
    [...buttons.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    const lu = data.lineups[i];
    view.src = `/assets/smokes/${lu.image}`;
    view.alt = `${t.viewAlt} ${lu.id}`;
    const tech = (t[`tech${lu.id}`] || lu.technique);
    const mark = (t[`mark${lu.id}`] || lu.landmark);
    caption.textContent = `${lu.id} · ${t[`area${lu.id}`] || lu.area} · ${tech}. ${t.aimAt} ${mark}.`;
    draw();
  }

  fetch('/assets/smokes/lineups.json')
    .then(r => r.json())
    .then(d => {
      data = d;
      canvas.width = d.width; canvas.height = d.height;
      slider.max = String(d.error_px.length - 1);
      d.lineups.forEach((lu, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'smoke-pick pixel'; b.textContent = lu.id;
        b.addEventListener('click', () => select(i));
        buttons.appendChild(b);
      });
      plan = new Image();
      plan.onload = () => select(0);
      plan.src = `/assets/smokes/${d.plan}`;
    });

  slider.addEventListener('input', draw);
  // redraw on theme switch (colours come from CSS variables)
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
