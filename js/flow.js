// GPU flow for the home page hero: a lattice-Boltzmann (D2Q9, BGK) solver in WebGL2 fragment shaders, flow past a
// cylinder at Re 150, with a flow-control switch and a live drag reading.
//
//   Solver    three RGBA32F textures: f0..f3 | f4..f7 | f8, rho, u, v. Pull streaming, half-way bounce-back.
//   Control   the cylinder's surface slides toward its rear (a moving-wall "belt"), which delays separation and calms
//             the wake. A fixed rule, not a learned policy, and the drag reading leaves out the power it would use.
//   Drag      momentum exchange summed over the cylinder's boundary links, read back without stalling the page.
//   Picture   dye released from the two sides of the cylinder (and by the pointer) plus vorticity.
//
// Without a real GPU (no WebGL2 float targets, or software rendering) it loads fluid.js, the CPU version.
(() => {
  'use strict';
  const canvas = document.getElementById('flow');
  if (!canvas) return;
  const self = document.currentScript;
  const hero = canvas.closest('.hero'), $ = id => document.getElementById(id);
  const PT = document.documentElement.lang.toLowerCase().startsWith('pt');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const OPTS = { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' };
  const fallback = () => { const s = document.createElement('script'); s.src = self.src.replace('flow.js', 'fluid.js'); document.body.append(s); };
  // Probe on a spare canvas: once a canvas has a WebGL context, the CPU version could no longer draw on it.
  const probe = document.createElement('canvas').getContext('webgl2', OPTS);
  const able = probe && probe.getExtension('EXT_color_buffer_float') && probe.getParameter(probe.MAX_DRAW_BUFFERS) >= 3;
  if (probe) probe.getExtension('WEBGL_lose_context')?.loseContext();
  if (!able) { fallback(); return; }

  // Phones and tablets get a coarser grid and half the frames. Everyone's flow rests after REST ms without a visitor's touch.
  const LITE = matchMedia('(pointer: coarse)').matches, REST = 30000, CELLS = LITE ? 110000 : 200000, GAP = LITE ? 30 : 14;
  const U0 = 0.1, RE = 150, BELT = 1;
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const ivec2 E[9] = ivec2[9](ivec2(0,0),ivec2(1,0),ivec2(0,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,1),ivec2(-1,1),ivec2(-1,-1),ivec2(1,-1));
const float WT[9] = float[9](4./9.,1./9.,1./9.,1./9.,1./9.,1./36.,1./36.,1./36.,1./36.);
const int OPP[9] = int[9](0,3,4,1,2,7,8,5,6);
const float U0 = ${U0};
uniform sampler2D A, B, C; uniform ivec2 size; uniform vec3 cyl; uniform float belt;
float feq(int i, float r, vec2 u){ float e = dot(vec2(E[i]), u); return WT[i]*r*(1. + 3.*e + 4.5*e*e - 1.5*dot(u,u)); }
float pop(ivec2 p, int i){ return i < 4 ? texelFetch(A,p,0)[i] : i < 8 ? texelFetch(B,p,0)[i-4] : texelFetch(C,p,0).x; }
bool solid(ivec2 p){ vec2 d = vec2(p) + .5 - cyl.xy; return dot(d,d) < cyl.z*cyl.z; }
// Surface velocity of the belt: along the wall, from the front of the cylinder to the back on both sides.
vec2 wall(vec2 q){ vec2 n = normalize(q + .5 - cyl.xy); return belt*U0*abs(n.y)*sign(n.y)*vec2(n.y, -n.x); }
float incoming(ivec2 p, int i){
  ivec2 s = p - E[i];
  if (solid(s)) return pop(p, OPP[i]) + 6.*WT[i]*dot(vec2(E[i]), wall(vec2(p) - .5*vec2(E[i])));
  return pop(s, i);
}
`;
  const VS = `#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1)*4. - 1., 0., 1.); }`;
  const INIT = HEAD + `layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){
  vec2 q = gl_FragCoord.xy, d = (q - cyl.xy)/cyl.z; vec2 u = vec2(U0, 0.);
  // A sideways nudge behind the cylinder, so the vortex street starts at once.
  u.y += .05*exp(-dot(d - vec2(3.,.6), d - vec2(3.,.6))/3.);
  if (solid(ivec2(q))) u = vec2(0.);
  float f[9]; for (int i=0;i<9;i++) f[i] = feq(i,1.,u);
  oA = vec4(f[0],f[1],f[2],f[3]); oB = vec4(f[4],f[5],f[6],f[7]); oC = vec4(f[8],1.,u);
}`;
  const STEP = HEAD + `layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
uniform float tau; uniform vec4 mouse; uniform float reach;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); float f[9];
  if (solid(p)) { for (int i=0;i<9;i++) f[i] = WT[i]; oA = vec4(f[0],f[1],f[2],f[3]); oB = vec4(f[4],f[5],f[6],f[7]); oC = vec4(f[8],1.,0.,0.); return; }
  if (p.x == 0 || p.y == 0 || p.y == size.y-1) {
    for (int i=0;i<9;i++) f[i] = feq(i,1.,vec2(U0,0.));
    oA = vec4(f[0],f[1],f[2],f[3]); oB = vec4(f[4],f[5],f[6],f[7]); oC = vec4(f[8],1.,U0,0.); return;
  }
  ivec2 q = p.x == size.x-1 ? p - ivec2(1,0) : p;
  float r = 0.; vec2 m = vec2(0.);
  for (int i=0;i<9;i++) { f[i] = incoming(q,i); r += f[i]; m += f[i]*vec2(E[i]); }
  vec2 u = m/r;
  // Thicker fluid next to the outer edges soaks up the wake and pressure waves.
  float edge = max(smoothstep(float(size.x)*.93, float(size.x), float(p.x)), 1. - smoothstep(0., 14., float(min(p.y, size.y-1-p.y))));
  float t = tau + .45*edge*edge;
  vec2 d = gl_FragCoord.xy - mouse.xy;
  vec2 ue = u + .06*exp(-dot(d,d)/(reach*reach))*step(1e-6, dot(mouse.zw,mouse.zw))*(mouse.zw - u);
  float s = length(ue); if (s > .24) ue *= .24/s;
  r = clamp(r, .7, 1.3);
  for (int i=0;i<9;i++) f[i] += (feq(i,r,u) - f[i])/t + feq(i,r,ue) - feq(i,r,u);
  oA = vec4(f[0],f[1],f[2],f[3]); oB = vec4(f[4],f[5],f[6],f[7]); oC = vec4(f[8],r,ue);
}`;
  // One fragment per column of the box around the cylinder: the force that column's boundary links pass to it.
  const FORCE = HEAD + `uniform ivec2 box; uniform int span; out vec4 o;
void main(){
  int x = box.x + int(gl_FragCoord.x); vec2 F = vec2(0.);
  for (int k=0;k<span;k++) { ivec2 p = ivec2(x, box.y + k); if (solid(p)) continue;
    for (int i=1;i<9;i++) if (solid(p - E[i])) F -= vec2(E[i])*(pop(p,OPP[i]) + incoming(p,i));
  }
  o = vec4(F, 0., 1.);
}`;
  // Half-float copy of velocity and vorticity, which every GPU can sample smoothly.
  const FIELD = HEAD + `out vec4 o;
vec2 vel(ivec2 p){ return texelFetch(C, clamp(p, ivec2(0), size-1), 0).zw; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy);
  float w = (vel(p+ivec2(1,0)).y - vel(p-ivec2(1,0)).y - vel(p+ivec2(0,1)).x + vel(p-ivec2(0,1)).x)*.5;
  vec2 d = gl_FragCoord.xy - cyl.xy; w *= smoothstep(cyl.z + .5, cyl.z + 2.5, length(d));
  o = vec4(vel(p), w*cyl.z*2./U0, 1.); }`;
  const DYE = HEAD + `uniform sampler2D field, dye; uniform float dt;
// Sharp (Catmull-Rom) sampling in nine linear reads, so the smoke stays crisp as it is carried along.
vec4 sharp(vec2 uv, vec2 n){
  vec2 q = uv*n, c = floor(q - .5) + .5, f = q - c;
  vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), w = w1 + w2;
  vec2 a = (c - 1.)/n, b = (c + w2/w)/n, d = (c + 2.)/n;
  vec4 s = (texture(dye, vec2(a.x,a.y))*w0.x + texture(dye, vec2(b.x,a.y))*w.x + texture(dye, vec2(d.x,a.y))*w3.x)*w0.y
    + (texture(dye, vec2(a.x,b.y))*w0.x + texture(dye, vec2(b.x,b.y))*w.x + texture(dye, vec2(d.x,b.y))*w3.x)*w.y
    + (texture(dye, vec2(a.x,d.y))*w0.x + texture(dye, vec2(b.x,d.y))*w.x + texture(dye, vec2(d.x,d.y))*w3.x)*w3.y;
  return clamp(s, 0., 1.2);
}
 uniform vec4 mouse; uniform float reach; uniform vec2 res; out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy/res, q = uv*vec2(size);
  vec2 mid = q - .5*dt*texture(field, uv).xy;
  vec2 from = q - dt*texture(field, mid/vec2(size)).xy;
  vec4 c = sharp(from/vec2(size), res); c.rgb *= exp(-dt*U0/(cyl.z*2.)*.03);
  // Wind-tunnel smoke: evenly spaced lines let in at the left edge.
  if (from.x < 2.) c = vec4(0., 0., 0., pow(.5 + .5*cos((q.y - cyl.y)*6.2832/(cyl.z*.62)), 5.));
  vec2 d = q - cyl.xy; float ring = exp(-pow((length(d) - cyl.z - 1.5)/2.2, 2.));
  c.r = max(c.r, ring*smoothstep(-.05,.35,d.y/cyl.z)); c.g = max(c.g, ring*smoothstep(-.05,.35,-d.y/cyl.z));
  vec2 m = q - mouse.xy; c.b = min(1.2, c.b + .5*exp(-dot(m,m)/(reach*reach*.3))*min(1., length(mouse.zw)/U0));
  o = c;
}`;
  const SHOW = HEAD + `uniform sampler2D field, dye; uniform vec2 res, texel; uniform float on, fade; out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy/res; vec4 c = texture(dye, uv); float w = texture(field, uv).z;
  vec3 bg = vec3(.043,.071,.125);
  float up = c.r, dn = c.g;
  // Light the dye as if it had height, which brings out the rolled-up layers.
  float hx = dot(texture(dye, uv+vec2(texel.x,0.)) - texture(dye, uv-vec2(texel.x,0.)), vec4(1.,1.,1.,.6));
  float hy = dot(texture(dye, uv+vec2(0.,texel.y)) - texture(dye, uv-vec2(0.,texel.y)), vec4(1.,1.,1.,.6));
  float lit = clamp(1. + 1.4*(hy - hx), .45, 1.9);
  vec3 warm = mix(vec3(.62,.16,.16), vec3(1.,.70,.32), smoothstep(.15,.95,up)), cool = mix(vec3(.05,.30,.50), vec3(.36,.90,.90), smoothstep(.15,.95,dn));
  float g = abs(w)/(abs(w) + 2.2);
  vec3 col = bg + (w < 0. ? vec3(.55,.24,.12) : vec3(.06,.36,.46))*g*g*.75;
  col += vec3(.30,.44,.60)*c.a*.62*lit;
  col = mix(col, warm*lit, .92*smoothstep(.02,.8,up)); col = mix(col, cool*lit, .92*smoothstep(.02,.8,dn)*(1. - .5*up));
  col += vec3(.45,.42,.95)*c.b*.55*lit;
  vec2 d = uv*vec2(size) - cyl.xy; float px = float(size.x)/res.x, r = length(d), in0 = smoothstep(px, -px, r - cyl.z - .5);
  vec2 n = d/cyl.z; float shade = .74 + .26*clamp(dot(normalize(vec3(n, .8)), normalize(vec3(-.5,.7,.8))), 0., 1.);
  vec3 body = vec3(.93,.92,.88)*shade; body = mix(body, vec3(.25,.76,.76), on*smoothstep(cyl.z*.80 - px, cyl.z*.80 + px, r));
  col = mix(col, body, in0);
  o = vec4(mix(bg, col, fade), 1.);
}`;

  let gl, P, W, H, R, dyeW, dyeH, lat, cur, field, dye, dcur, force, pbo, fence, tau, cx, cy, scale;
  let steps = 0, belt = 0, on = false, running = !calm, visible = true, fade = 0, silent = 0, lost = false;
  let base = 0, drag = 0, raw = 0, batch = 10, last = 0, slow = 0, tick = 0, samples = [], refresh = false, quiet = 0, kick = 0, active = performance.now(), resting = false;
  const mouse = { x: 0, y: 0, u: 0, v: 0, has: false };

  function program(fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const loc = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name] = [gl.getUniformLocation(p, u.name), u.type]; }
    return { p, loc };
  }
  function target(w, h, formats, filter) {
    const tex = formats.map(f => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    });
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { fb, tex, w, h, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE };
  }
  const drop = t => { if (t) { gl.deleteFramebuffer(t.fb); t.tex.forEach(x => gl.deleteTexture(x)); } };
  function draw(prog, dst, vals) {
    gl.useProgram(prog.p); let unit = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
    const l = lat[cur], all = { A: l.tex[0], B: l.tex[1], C: l.tex[2], size: [W, H], cyl: [cx, cy, R], belt, ...vals };
    for (const [name, [at, type]] of Object.entries(prog.loc)) {
      const v = all[name];
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at, unit++); }
      else if (type === gl.FLOAT) gl.uniform1f(at, v); else if (type === gl.INT) gl.uniform1i(at, v);
      else if (type === gl.INT_VEC2) gl.uniform2i(at, ...v); else if (type === gl.FLOAT_VEC2) gl.uniform2f(at, ...v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3f(at, ...v); else gl.uniform4f(at, ...v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Lay the grid over the hero: cylinder just right of the text, or in the open band under it on narrow screens.
  function layout() {
    const box = canvas.getBoundingClientRect(); if (!box.width || !box.height) return false;
    const lede = hero.querySelector('.hero-lede').getBoundingClientRect(), stats = hero.querySelector('.hero-stats').getBoundingClientRect();
    const beside = matchMedia('(min-width: 1001px)').matches, // same breakpoint as .hero.gpu in style.css
       dpr = Math.min(devicePixelRatio || 1, LITE ? 1.25 : 1.5);
    const dia = beside ? Math.min(84, Math.max(56, box.width * .05)) : 46;
    const cell = Math.max(dia / (LITE ? 26 : 34), Math.sqrt(box.width * box.height / CELLS));
    W = Math.round(box.width / cell); H = Math.round(box.height / cell); scale = W / box.width; R = dia / 2 * scale;
    const right = lede.right - box.left;
    cx = (beside ? right + dia * 1.05 : box.width * .2) * scale;
    cy = H - (beside ? box.height * .43 : (stats.bottom - box.top + 88)) * scale;
    tau = .5 + 3 * U0 * 2 * R / RE;
    canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr);
    dyeW = Math.round(W * (LITE ? 1.6 : 2)); dyeH = Math.round(dyeW * H / W);
    return true;
  }
  function start() {
    if (!layout()) return false;
    [...(lat || []), field, ...(dye || []), force].forEach(drop);
    const f = [gl.RGBA32F, gl.RGBA32F, gl.RGBA32F];
    lat = [target(W, H, f, gl.NEAREST), target(W, H, f, gl.NEAREST)]; cur = 0;
    field = target(W, H, [gl.RGBA16F], gl.LINEAR);
    dye = [target(dyeW, dyeH, [gl.RGBA16F], gl.LINEAR), target(dyeW, dyeH, [gl.RGBA16F], gl.LINEAR)]; dcur = 0;
    force = target(2 * Math.ceil(R) + 6, 1, [gl.RGBA32F], gl.NEAREST);
    if (![...lat, field, ...dye, force].every(t => t.ok)) return false;
    if (fence) { gl.deleteSync(fence); gl.deleteBuffer(pbo); fence = null; }
    cur = 1; draw(P.init, lat[0], {}); cur = 0;
    steps = 0; belt = 0; base = drag = 0; samples = []; fade = 0; quiet = spin(); kick = 0;
    silent = running ? 0 : Math.round(spin() + 10 * turn());
    return true;
  }
  const turn = () => 2 * R / U0;           // steps for the stream to cross one diameter
  const spin = () => Math.round((LITE ? 45 : 55) * turn()); // start-up: the wake is regular and the no-control drag is known
  function advance(n, m) {
    const v = { tau, mouse: m, reach: R * 1.1 };
    const goal = on && base ? BELT : 0, rate = 1 / (1.5 * turn());
    // Switching off leaves a perfectly even wake, so a short sideways push gets the vortices going again.
    if (kick > 0) { v.mouse = [cx + 2.5 * R, cy + .6 * R, U0, .12]; kick -= n; }
    if (on || kick > 0 || m[2] || m[3]) quiet = Math.max(quiet, steps + n + 20 * turn());
    for (let k = 0; k < n; k++) { belt += (goal - belt) * rate; draw(P.step, lat[1 - cur], v); cur = 1 - cur; }
    steps += n;
    draw(P.field, field, {});
    draw(P.dye, dye[1 - dcur], { field: field.tex[0], dye: dye[dcur].tex[0], dt: n, mouse: m, reach: R * 1.1, res: [dyeW, dyeH] }); dcur = 1 - dcur;
  }
  function measure() {
    if (fence) {
      const s = gl.clientWaitSync(fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence); fence = null;
      const a = new Float32Array(force.w * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(pbo);
      let fx = 0; for (let i = 0; i < a.length; i += 4) fx += a[i];
      raw = fx / (U0 * U0 * R);             // drag coefficient: F / (rho U^2 D / 2)
      if (!Number.isFinite(raw)) { start(); return; }
      const now = steps; samples.push([now, raw]);
      while (samples.length > 3 && now - samples[0][0] > 6 * turn()) samples.shift();
      drag = samples.reduce((t, x) => t + x[1], 0) / samples.length;
      // The no-control drag: first taken once the wake is regular, then kept fresh while nobody is stirring.
      if (now > quiet) base = drag;
    }
    const b = Math.ceil(R) + 3;
    draw(P.force, force, { box: [Math.floor(cx) - b, Math.floor(cy) - b], span: 2 * b });
    pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, force.w * 16, gl.STREAM_READ); gl.readPixels(0, 0, force.w, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  const show = () => draw(P.show, null, { field: field.tex[0], dye: dye[dcur].tex[0], res: [canvas.width, canvas.height], texel: [1 / dyeW, 1 / dyeH], on: belt / BELT, fade });

  const T = PT ? { on: 'Ligar o controle', off: 'Desligar o controle', cd: 'Arrasto', wait: 'medindo…', pause: 'Pausar', play: 'Reproduzir',
    hint: 'Simulação ao vivo do escoamento em torno de um cilindro. Mova o cursor para agitá-lo.', hintOn: 'A superfície do cilindro agora se move com o escoamento, e a esteira se acalma.' }
    : { on: 'Turn control on', off: 'Turn control off', cd: 'Drag', wait: 'measuring…', pause: 'Pause', play: 'Play',
      hint: 'Live simulation of flow past a cylinder. Move your cursor to stir it.', hintOn: 'The cylinder’s surface now moves with the flow, so the wake calms down.' };
  const ui = { panel: $('flow-panel'), control: $('flow-control'), value: $('flow-drag'), bar: $('flow-bar'), hint: hero.querySelector('.flow-hint'), toggle: $('flow-toggle'), hud: $('flow-hud') };
  function sync() {
    ui.control.textContent = on ? T.off : T.on; ui.control.setAttribute('aria-pressed', String(on)); ui.hint.textContent = on ? T.hintOn : T.hint;
    ui.toggle.textContent = running ? T.pause : T.play; ui.toggle.setAttribute('aria-pressed', String(!running));
  }
  function readout() {
    if (!base) { ui.value.textContent = T.wait; ui.bar.style.width = '100%'; return; }
    const k = Math.max(0, drag / base), pct = Math.round((1 - k) * 100), n = drag.toFixed(2);
    ui.value.textContent = (PT ? n.replace('.', ',') : n) + (pct >= 3 ? ` (−${pct}%)` : ''); ui.bar.style.width = Math.min(100, k * 100) + '%';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (lost) return;
    if (now - last < GAP) return;             // also keeps 120 Hz screens from doing double work
    const gap = now - last; last = now;
    if (running && !resting && now - active > REST) { resting = true; readout(); }
    if (!visible || resting || (!running && !silent && !refresh)) return;
    if (gap < 250) {                          // match the work to what this GPU keeps up with
      slow += ((gap > (LITE ? 42 : 24) ? 1 : 0) - slow) * .08;
      if (slow > .5) { batch = Math.max(3, batch * .85); slow = .2; } else if (slow < .04 && batch < 14) batch += .05;
    }
    tick++;
    if (silent) {                             // paused or reduced motion: compute out of sight, then show the result
      for (let k = 0; k < 4; k++) { const n = Math.min(12, silent); if (n) advance(n, [0, 0, 0, 0]); silent -= n; }
      measure(); if (!silent) { fade = 1; refresh = true; }
    } else if (running) {
      const quick = steps < spin() ? 5 : 1; // hurry through the start-up
      const m = [mouse.x, mouse.y, mouse.u, mouse.v];
      for (let k = 0; k < quick; k++) advance(Math.round(Math.min(batch, R * .75)), m);
      mouse.u *= .9; mouse.v *= .9; if (Math.hypot(mouse.u, mouse.v) < .004) mouse.u = mouse.v = 0;
      if (tick % 4 === 0) measure();
      fade = Math.min(1, fade + .02);
    }
    if (!silent || fade) { show(); refresh = false; }
    if (tick % 8 === 0 || !running) readout();
  }

  function boot() {
    gl = canvas.getContext('webgl2', OPTS); if (!gl) return false;
    gl.getExtension('EXT_color_buffer_float'); lat = dye = field = force = pbo = fence = null;
    P = Object.fromEntries(Object.entries({ init: INIT, step: STEP, force: FORCE, field: FIELD, dye: DYE, show: SHOW }).map(([k, f]) => [k, program(f)]));
    return start();
  }

  hero.classList.add('gpu'); ui.panel.hidden = false;
  if (!boot()) { hero.classList.remove('gpu'); ui.panel.hidden = true; const c = canvas.cloneNode(); canvas.replaceWith(c); fallback(); return; }
  sync(); readout();
  // Any sign of a visitor wakes it.
  const wake = () => { active = performance.now(); resting = false; };
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll']) addEventListener(e, wake, { passive: true });
  ui.control.addEventListener('click', () => { on = !on; kick = on || !base ? 0 : 2 * turn(); sync(); if (!running) silent = Math.round(45 * turn()) + (base ? 0 : silent); });
  ui.toggle.addEventListener('click', () => { running = !running; if (running) silent = 0; sync(); });
  hero.addEventListener('pointermove', e => {
    const b = canvas.getBoundingClientRect(), x = (e.clientX - b.left) * scale, y = H - (e.clientY - b.top) * scale;
    if (mouse.has) {
      const u = (x - mouse.x) * .02, v = (y - mouse.y) * .02, s = Math.hypot(u, v), k = s > .2 ? .2 / s : 1;
      mouse.u = mouse.u * .6 + u * k * .7; mouse.v = mouse.v * .6 + v * k * .7;
    }
    mouse.x = x; mouse.y = y; mouse.has = true;
  });
  hero.addEventListener('pointerleave', () => { mouse.has = false; });
  new IntersectionObserver(es => { visible = es.at(-1).isIntersecting; if (visible) wake(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = !boot(); });
  // Only a new width restarts the flow: phones change the height whenever the address bar hides.
  let width = innerWidth, timer;
  new ResizeObserver(() => { if (innerWidth === width) return; clearTimeout(timer); timer = setTimeout(() => { width = innerWidth; if (!lost) start(); }, 250); }).observe(canvas);

  // Read-only hook for the automated tests. Inactive unless the page opts in.
  if (window.__FLUID_DEBUG__) window.__FLUID_DEBUG__.flow = { get drag() { return drag; }, get raw() { return raw; }, get base() { return base; }, get steps() { return steps; }, get batch() { return batch; }, get resting() { return resting; },
    get turn() { return turn(); }, get geom() { return { x: cx / scale, y: (H - cy) / scale, r: R / scale, W, H, D: 2 * R, tau }; }, run(n) { while (n > 0) { advance(Math.min(12, n), [0, 0, 0, 0]); n -= 12; } const b = Math.ceil(R) + 3, a = new Float32Array(force.w * 4); draw(P.force, force, { box: [Math.floor(cx) - b, Math.floor(cy) - b], span: 2 * b });
      gl.readPixels(0, 0, force.w, 1, gl.RGBA, gl.FLOAT, a); return a.reduce((t, x, i) => t + (i % 4 ? 0 : x), 0) / (U0 * U0 * R); } };
  requestAnimationFrame(frame);
})();
