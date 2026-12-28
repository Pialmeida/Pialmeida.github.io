// The three camera views in the smoke demo: what the thrower sees, the window from mid, and what a player in the window sees.
// The pictures are game screenshots, each matched to a depth map of the same view from the lineup tool. The grenade follows
// its simulated path, and the smoke is a volume drawn by a WebGL shader that uses those depth maps, so walls and boxes
// hide it. Data: /assets/smokes/views.json (game units, z up).
(() => {
  'use strict';
  const R = 144, RISE = 58, DIR = '/assets/smokes/';
  const frag = `precision highp float;varying vec2 v;uniform sampler2D depth;uniform float time,g,floorZ;uniform vec2 lens;uniform vec3 F,X,U,c,eye;
  const vec3 SUN=vec3(-.372,.335,.866);const float WALL=-1088.;const vec4 HOLE=vec4(-625.,-95.,72.,36.);
  float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float dens(vec3 q){float r=length(q*vec3(1.,1.,1.12))/max(g,.05);if(r>1.3)return 0.;vec3 p=q*3.3+vec3(time*.05,time*.03,-time*.1)+20.;
    float n=.55*noise(p)+.29*noise(p*2.1+7.)+.16*noise(p*4.4+3.);return 1.-smoothstep(.74,1.04,r+(n-.5)*.8);}
  // The grenade lands in the room behind the window: outside that wall, smoke only comes out through the opening.
  float room(vec3 w){float e=w.x-WALL;if(e<0.)return w.z<floorZ?0.:1.;float side=length(max(abs(w.yz-HOLE.xy)-HOLE.zw,0.));return 1.-smoothstep(e*.55,16.+e*1.15,side);}
  void main(){
    vec2 s=(v-.5)*vec2(lens.x,-lens.y);vec3 rd=F+s.x*X+s.y*U;float z=16.*pow(500.,texture2D(depth,v).r),len=length(rd);
    vec3 o=-c;float inside=step(length(c),float(${R})),A=dot(rd,rd),B=dot(o,rd),C=dot(o,o)-${(R * R * 2.7).toFixed(1)},D=B*B-A*C;vec3 col=vec3(0.);float a=0.;
    if(D>0.&&g>.01){
      float q=sqrt(D),t0=max((-B-q)/A,2.),t1=min((-B+q)/A,z);
      if(t1>t0){
        float dt=(t1-t0)/52.,t=t0+dt*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        for(int j=0;j<52;j++){
          vec3 at=rd*t+eye,p=(rd*t-c)/${R}.;if(at.x>WALL)p.x-=(at.x-WALL)*.3/${R}.;p.yz*=.8;float d=dens(p)*room(at);
          if(d>.01){float sh=dens(p+SUN*.22)*.55+dens(p+SUN*.6)*.45,l=clamp(1.-sh*.78+p.z*.3,0.,1.);
            // From inside the cloud, show its billows instead of an even grey.
            if(inside>.5){vec3 w=p*5.+vec3(time*.16,time*.1,-time*.22)+40.;float b=.6*noise(w)+.4*noise(w*2.3+9.);d*=max(smoothstep(.3,.62,b),.6*smoothstep(.55,.97,g));l=clamp(.18+(b-.38)*2.3+p.z*.35-sh*.12,0.,1.);}
            vec3 k=mix(vec3(.47,.49,.53),vec3(.98,.95,.89),l);float al=1.-exp(-d*dt*len*mix(.05,.05+.03*smoothstep(.6,1.,g),inside));col+=(1.-a)*al*k;a+=(1.-a)*al;}
          if(a>.985)break;t+=dt;
        }
      }
    }
    gl_FragColor=vec4(col,a);
  }`;

  // One WebGL canvas, never shown, draws the smoke for every view; the result is copied into each view's own canvas.
  function shader() {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return null;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const u = {}; for (const n of ['time', 'g', 'floorZ', 'lens', 'F', 'X', 'U', 'c', 'eye']) u[n] = gl.getUniformLocation(prog, n);
    const textures = new Map();
    return {
      draw(view, center, floor, grow, time, w, h) {
        if (gl.isContextLost()) return null;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        if (!textures.has(view.name)) {
          const tex = gl.createTexture(); textures.set(view.name, tex); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, view.depthImage);
          for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        }
        gl.bindTexture(gl.TEXTURE_2D, textures.get(view.name)); gl.viewport(0, 0, w, h);
        gl.uniform1f(u.time, time); gl.uniform1f(u.g, grow); gl.uniform1f(u.floorZ, floor); gl.uniform2f(u.lens, 2 * view.tan * 16 / 9, 2 * view.tan);
        gl.uniform3fv(u.F, view.F); gl.uniform3fv(u.eye, view.pos); gl.uniform3fv(u.X, view.X); gl.uniform3fv(u.U, view.U); gl.uniform3fv(u.c, center.map((p, i) => p - view.pos[i]));
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); return canvas;
      },
    };
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function camera(def, vfov) {
    const rad = Math.PI / 180, p = def.cam.pitch * rad, y = def.cam.yaw * rad, cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
    const depthImage = await load(`${DIR}${def.image}_depth.png`), c = document.createElement('canvas'), w = c.width = depthImage.naturalWidth, h = c.height = depthImage.naturalHeight, x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(depthImage, 0, 0); const px = x.getImageData(0, 0, w, h).data;
    const view = { name: def.image, depthImage, pos: def.cam.pos, F: [cp * cy, cp * sy, -sp], X: [sy, -cy, 0], U: [sp * cy, sp * sy, cp], tan: Math.tan(vfov * rad / 2) };
    // Where a point of the map shows up in the picture (0 to 1 each way), and whether something is in front of it.
    view.project = q => {
      const d = q.map((v, i) => v - view.pos[i]), z = dot(d, view.F); if (z < 12) return null;
      const u = .5 + dot(d, view.X) / z / (2 * view.tan * 16 / 9), v = .5 - dot(d, view.U) / z / (2 * view.tan); if (u < -.2 || u > 1.2 || v < -.2 || v > 1.2) return null;
      const i = (Math.min(h - 1, Math.max(0, Math.floor(v * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(u * w)))) * 4;
      return { u, v, z, seen: z < 16 * Math.pow(500, px[i] / 255) * 1.04 + 8 };
    };
    return view;
  }

  window.SmokeViews = async () => {
    const data = await (await fetch(`${DIR}views.json`)).json(), gl = shader(), cams = new Map(); let scale = 1, slow = 0;
    const get = def => { if (!cams.has(def.image)) cams.set(def.image, camera(def, data.vfov)); return cams.get(def.image); };
    function paint(canvas, view, t, f, grow, time) {
      const w = canvas.width = Math.min(1280, Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2))) || 640, h = canvas.height = Math.round(w * 9 / 16), ctx = canvas.getContext('2d'), k = w / 640;
      const c = [t.rest[0], t.rest[1], t.rest[2] + RISE];
      const last = f * (t.path.length - 1), n = Math.floor(last), line = () => {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const [width, color] of [[5 * k, 'rgba(8,20,30,.35)'], [2.4 * k, '#46e0dc']]) {
          ctx.lineWidth = width; ctx.strokeStyle = color; ctx.beginPath(); let on = false;
          for (let i = 0; i <= n; i++) { const q = view.project(t.path[i]); if (q && q.seen) { if (on) ctx.lineTo(q.u * w, q.v * h); else ctx.moveTo(q.u * w, q.v * h); on = true; } else on = false; }
          ctx.stroke();
        }
      };
      line();
      if (f < 1) {
        const a = t.path[n], b = t.path[Math.min(n + 1, t.path.length - 1)], q = view.project(a.map((v, i) => v + (b[i] - v) * (last - n)));
        if (q && q.seen) { const r = Math.min(13 * k, Math.max(4 * k, 5 * h / (2 * view.tan * q.z))), x = q.u * w, y = q.v * h, s = ctx.createRadialGradient(x - r * .4, y - r * .4, r * .1, x, y, r); s.addColorStop(0, '#dfe6d8'); s.addColorStop(1, '#55604c'); ctx.fillStyle = s; ctx.strokeStyle = 'rgba(8,16,20,.8)'; ctx.lineWidth = 1.2 * k; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      }
      if (grow <= 0) return;
      const sw = Math.round(Math.min(640, w * .75) * scale), smoke = gl && gl.draw(view, c, t.rest[2] - 1, grow, time, sw, Math.round(sw * 9 / 16));
      if (smoke) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(smoke, 0, 0, w, h); return; }
      // No WebGL: a plain soft disc where the smoke would be.
      const near = Math.hypot(...c.map((v, i) => v - view.pos[i])) < R, q = view.project(c); if (!near && !(q && q.seen)) return;
      const x = near ? w / 2 : q.u * w, y = near ? h / 2 : q.v * h, r = near ? w * grow : R * grow * h / (2 * view.tan * q.z), s = ctx.createRadialGradient(x, y, r * .5, x, y, r); s.addColorStop(0, 'rgba(214,214,212,.97)'); s.addColorStop(1, 'rgba(214,214,212,0)'); ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
    }
    return {
      image: id => `${DIR}${data.throws[id].image}.webp`,
      async prepare(id) { const t = data.throws[id]; return { t, cams: await Promise.all([get(t), get(data.front), get(data.window)]) }; },
      draw(canvases, p, f, grow, time) { canvases.forEach((c, i) => paint(c, p.cams[i], p.t, f, grow, time)); },
      // Called with each frame's duration: if the computer can't keep up, draw the smoke at a lower resolution.
      pace(ms) { if (ms > 40) { if (++slow > 10 && scale > .35) { scale *= .7; slow = 0; } } else slow = Math.max(0, slow - 1); },
    };
  };
})();
