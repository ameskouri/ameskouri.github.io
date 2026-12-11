// ameskouri.github.io: header armillary, Figures 1 and 2, and the Background line figures. The page works without it.

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pointer offset from the window centre, -0.5 to 0.5 on each axis.
const pointer = { x: 0, y: 0 };
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = 0.5 - e.clientY / innerHeight; }, { passive: true });
}

// Header armillary: a meridian and three nested gimbal rings, ray-marched in a WebGL 2 fragment shader and centred
// on .object-slot. Pauses off screen, in hidden tabs and on click (state kept in sessionStorage); drawn still under
// reduced motion. No WebGL 2, no object.
(() => {
  const plate = document.querySelector('.plate');
  const canvas = document.getElementById('object');
  const slot = document.getElementById('object-slot');
  if (!plate || !canvas || !slot) return;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return;

  const vertex = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
  const fragment = `#version 300 es
precision highp float;
uniform vec3 slot;      // centre of the object's space (buffer pixels from the lower left) and its radius
uniform vec2 lean;      // the turn toward the pointer
uniform vec3 gimbal;    // the outer, middle and inner rings' angles
uniform vec3 ground;    // the plate's colour, read from the stylesheet
uniform float light;    // how light that colour is, 0 to 1: the studio darkens as the page lightens, so the metal stands out
uniform float fine;     // samples per pixel along each side: 1, or 2 on screens of ordinary density
out vec4 color;

// radius, and half the thickness and half the width, of the meridian and the three moving rings
const float RM = 1.6, RA = 1.36, RB = 1.12, RC = 0.88;
const vec2 HM = vec2(0.017, 0.05), HA = vec2(0.02, 0.072), HB = vec2(0.02, 0.066), HC = vec2(0.018, 0.058);
const float EDGE = 0.011;   // the rounding of every ring's edges, wider than a pixel so highlights stay smooth
mat3 TM, TA, TB, TC;        // from the world into each ring's own frame

mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

// a flat band bent into a ring of radius R in its own xy plane
float ring(vec3 p, float R, vec2 h) {
  vec2 d = abs(vec2(length(p.xy) - R, p.z)) - h + EDGE;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - EDGE;
}
// a pair of pins along the y axis, joining radius a to radius b on both sides of the centre
float pins(vec3 p, float a, float b, float r) {
  vec3 q = vec3(p.x, abs(p.y) - 0.5 * (a + b), p.z);
  vec2 d = abs(vec2(length(q.xz), q.y)) - vec2(r, 0.5 * (b - a));
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

// the scene: the distance to the nearest surface, and in m what it is (0-3 the rings, 4 the pins, 5 the core)
float scene(vec3 p, out float m) {
  vec3 pa = TA * p, pb = TB * p, pc = TC * p;
  float d = ring(TM * p, RM, HM); m = 0.0;
  float e = ring(pa, RA, HA); if (e < d) { d = e; m = 1.0; }
  e = ring(pb, RB, HB); if (e < d) { d = e; m = 2.0; }
  e = ring(pc, RC, HC); if (e < d) { d = e; m = 3.0; }
  e = min(min(pins(pa, RA, RM, 0.03), pins(pa.yxz, RB, RA, 0.028)), min(pins(pb, RC, RB, 0.026), pins(pc.yxz, 0.0, RC, 0.012)));
  if (e < d) { d = e; m = 4.0; }
  e = length(p) - 0.24; if (e < d) { d = e; m = 5.0; }
  return d;
}
float scene(vec3 p) { float m; return scene(p, m); }

vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0) * 0.0006;
  return normalize(k.xyy * scene(p + k.xyy) + k.yyx * scene(p + k.yyx) + k.yxy * scene(p + k.yxy) + k.xxx * scene(p + k.xxx));
}

// engraved scale: ticks every 5 degrees, long ticks every 30, one groove; returns cut depth 0-1
float scale(vec3 p, float m, float px) {
  vec3 l; float R; vec2 h;
  if (m < 0.5) { l = TM * p; R = RM; h = HM; }
  else if (m < 1.5) { l = TA * p; R = RA; h = HA; }
  else if (m < 2.5) { l = TB * p; R = RB; h = HB; }
  else { l = TC * p; R = RC; h = HC; }
  if (length(l.xy) < R + h.x * 0.5) return 0.0;
  float s = atan(l.y, l.x) * R, z = l.z / h.y;
  float s5 = 6.2831853 * R / 72.0, s30 = s5 * 6.0;
  float f5 = abs(mod(s + 0.5 * s5, s5) - 0.5 * s5), f30 = abs(mod(s + 0.5 * s30, s30) - 0.5 * s30);
  float w = 0.0035, a = px + 0.0008, zf = px / h.y + 0.02;
  float tick = (1.0 - smoothstep(w - a, w + a, f5)) * smoothstep(0.15 - zf, 0.15 + zf, z);
  tick = max(tick, (1.0 - smoothstep(w * 1.5 - a, w * 1.5 + a, f30)) * smoothstep(-0.45 - zf, -0.45 + zf, z));
  float groove = 1.0 - smoothstep(0.004 - a, 0.004 + a, abs(z + 0.62) * h.y);
  return max(tick, groove) * smoothstep(0.98, 0.8, abs(z));
}

// environment light: overhead softbox, key upper left, strip right, two rims behind, low fill, horizon band
float panel(vec2 at, vec2 centre, vec2 size) {
  vec2 q = abs(at - centre) / size;
  return smoothstep(1.0, 0.7, q.x) * smoothstep(1.0, 0.72, q.y);
}
vec3 studio(vec3 d) {
  vec2 at = vec2(atan(d.x, d.z), asin(clamp(d.y, -1.0, 1.0)));
  // room tone: grey on a dark page, near black on a light one
  float wall = mix(0.34, 0.012, light);
  vec3 c = vec3(mix(wall * 1.3, wall * 0.35, smoothstep(-0.05, 0.45, at.y)));
  c += vec3(wall * 0.8 + 0.02) * smoothstep(-0.1, -0.9, at.y);
  c += vec3(0.5, 0.53, 0.6) * exp(-abs(at.y + 0.02) * 13.0);
  c += vec3(1.0, 0.99, 0.97) * 2.6 * panel(at, vec2(-0.3, 1.15), vec2(1.5, 0.38));
  c += vec3(1.0, 0.98, 0.95) * 3.0 * panel(at, vec2(-0.95, 0.42), vec2(0.36, 0.3));
  c += vec3(0.86, 0.91, 1.0) * 2.6 * panel(at, vec2(1.2, 0.12), vec2(0.075, 0.78));
  c += vec3(0.92, 0.95, 1.0) * 2.0 * panel(at, vec2(2.55, 0.25), vec2(0.1, 0.6));
  c += vec3(0.92, 0.95, 1.0) * 1.7 * panel(at, vec2(-2.45, 0.05), vec2(0.09, 0.55));
  c += vec3(0.55, 0.6, 0.68) * 0.5 * panel(at, vec2(0.25, -0.05), vec2(0.75, 0.32));
  return c;
}

vec3 shade(vec2 frag) {
  vec2 uv = (frag - slot.xy) / slot.z;
  vec3 bg = ground;   // page colour, no glow
  vec3 ro = vec3(0.0, 0.0, 4.6), rd = normalize(vec3(uv * 0.4, -1.0));
  mat3 turn = rotY(lean.x * 0.6) * rotX(-lean.y * 0.4);
  ro = turn * ro; rd = turn * rd;
  float b = dot(ro, rd), c = dot(ro, ro) - 1.7 * 1.7, disc = b * b - c;
  if (disc <= 0.0) return bg;
  // march, remembering where the ray passed closest to the surface (in pixels), so edges can be smoothed
  float pix = 0.4 / (slot.z * fine);
  float t = max(0.0, -b - sqrt(disc)), far = -b + sqrt(disc), m = 0.0, near = 1e9, nearT = t;
  for (int i = 0; i < 140; i++) {
    float d = scene(ro + rd * t, m);
    float a = d / (t * pix);
    if (a < near) { near = a; nearT = t; }
    if (a < 0.05) break;
    t += d * 0.9;
    if (t > far) break;
  }
  float cover = clamp(1.0 - near, 0.0, 1.0);
  if (cover <= 0.0) return bg;
  t = nearT;
  vec3 p = ro + rd * t;
  scene(p, m);
  vec3 n = normalAt(p), v = -rd, r = reflect(rd, n);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float ao = clamp(scene(p + n * 0.09) / 0.09, 0.3, 1.0);
  vec3 key = normalize(vec3(-0.55, 0.75, 0.45));
  vec3 fill = vec3(mix(0.13, 0.006, light)) * (0.6 + 0.4 * n.y) + vec3(0.06, 0.06, 0.058) * clamp(dot(n, key), 0.0, 1.0);
  vec3 lit;
  if (m > 4.5) {
    // the core: black lacquer, dark except for the studio's reflections
    float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
    lit = fill * ao * 0.5 + studio(r) * fres;
  } else {
    // polished silver: the studio reflected, the engraved lines dark
    vec3 f0 = vec3(0.9, 0.91, 0.93);
    vec3 fres = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
    float cut = m < 3.5 ? scale(p, m, t * pix) : 0.0;
    lit = (studio(r) * fres * (1.0 - 0.85 * cut) + fill) * ao;
  }
  lit *= mix(1.0, 0.55, smoothstep(3.6, 6.0, t));   // the far side of the instrument a little darker
  lit = 1.0 - exp(-lit * 1.3);                       // a gentle tone curve so the highlights roll off
  return mix(bg, lit, cover);
}

void main() {
  mat3 tilt = rotX(0.3) * rotZ(-0.41);   // the polar axis leans 23.4 degrees, the instrument tipped toward the viewer
  TM = rotY(0.95) * tilt;
  TA = rotY(gimbal.x) * tilt;
  TB = rotX(gimbal.y) * TA;
  TC = rotY(gimbal.z) * TB;
  vec3 col = vec3(0.0);
  int n = int(fine);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    if (i >= n || j >= n) continue;
    col += shade(gl_FragCoord.xy + (vec2(float(i), float(j)) + 0.5) / fine - 0.5);
  }
  col /= fine * fine;
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 300.0;
  color = vec4(col, 1.0);
}`;

  const compile = (type, src) => {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return sh;
    console.warn(gl.getShaderInfoLog(sh)); return null;
  };
  const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle covers the plate
  const at = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['slot', 'lean', 'gimbal', 'ground', 'light', 'fine'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  // Native density, 2x2 supersampling below 1.5 dpr. If the median frame gap over 90 frames passes 24 ms, draw every
  // other frame first, then lower the resolution.
  let fine = 1, quality = 1, every = 1, steps = 0;
  const size = () => {
    const dpr = window.devicePixelRatio || 1;
    fine = dpr < 1.5 && quality === 1 ? 2 : 1;
    const scale = Math.max(0.75, Math.min(dpr, 2)) * quality;
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const m = getComputedStyle(plate).backgroundColor.match(/[\d.]+/g) || [7, 9, 14];
    gl.uniform3f(u.ground, m[0] / 255, m[1] / 255, m[2] / 255);
    const lum = (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
    gl.uniform1f(u.light, Math.min(1, Math.max(0, (lum - 0.15) / 0.6)));
    gl.uniform1f(u.fine, fine);
    const box = canvas.getBoundingClientRect(), s = slot.getBoundingClientRect();
    const cx = (s.left + s.width / 2 - box.left) * (w / box.width), cy = h - (s.top + s.height / 2 - box.top) * (h / box.height);
    gl.uniform3f(u.slot, cx, cy, Math.min(s.width, s.height) / 2 * (w / box.width));
  };
  const gaps = [];
  let last = 0, tick = 0;
  const pace = (now) => {
    if (steps < 3 && last && now - last < 200) {
      gaps.push(now - last);
      if (gaps.length === 90) {
        gaps.sort((a, b) => a - b);
        if (gaps[45] > 24) { if (every === 1) every = 2; else { quality *= 0.75; size(); } steps++; } else steps = 3;
        gaps.length = 0;
      }
    }
  };

  // the rings' angles: folded into the meridian's plane at first, then each turning or rocking on its own pins
  const lean = { x: 0, y: 0 };
  let clock = 0, open = 0, boost = 0;
  const ease = (x) => x * x * (3 - 2 * x);
  const angles = () => {
    const e = ease(open), t = clock;
    return [0.95 + e * (1.3 + 0.17 * t), e * (1.05 + 0.62 * Math.sin(0.21 * t)), e * (0.95 + 0.31 * t)];
  };
  const draw = () => { gl.uniform2f(u.lean, lean.x, lean.y); gl.uniform3f(u.gimbal, ...angles()); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const frame = (now) => {
    const dt = last && now - last < 200 ? (now - last) / 1000 : 0;
    pace(now); last = now;
    open = Math.min(1, open + dt / 2.8);
    drive += (goal - drive) * (1 - Math.exp(-dt * 4)); if (goal === 0 && drive < 0.004) drive = 0;
    clock += dt * (1 + boost) * drive; boost *= Math.exp(-dt * 2.2);
    lean.x += (pointer.x - lean.x) * 0.05 * drive; lean.y += (pointer.y - lean.y) * 0.05 * drive;
    if (++tick % every === 0) draw();
  };

  let paused = false;
  try { paused = sessionStorage.getItem('motion') === 'stopped'; } catch {}
  if (calm || paused) { open = 1; clock = 12; }
  let drive = paused ? 0 : 1, goal = drive;
  size(); draw();
  canvas.classList.add('is-live');
  new ResizeObserver(() => { size(); draw(); }).observe(plate);
  if (document.fonts) document.fonts.ready.then(() => { size(); draw(); });
  if (calm) return;

  // scrolling spins the rings a little faster for a moment
  let lastY = scrollY;
  addEventListener('scroll', () => { boost = Math.min(5, boost + Math.abs(scrollY - lastY) * 0.012); lastY = scrollY; }, { passive: true });

  // runs only while visible; ends once a pause has coasted to a stop
  let raf = 0, visible = true;
  const still = () => goal === 0 && drive === 0 && open === 1;
  const loop = (now) => { frame(now); if (still()) { draw(); raf = 0; } else raf = requestAnimationFrame(loop); };
  const run = () => { cancelAnimationFrame(raf); raf = 0; last = 0; if (visible && !document.hidden && !still()) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);

  // click or tap on the rings toggles motion; the button does the same from the keyboard
  const toggle = document.querySelector('.motion-toggle');
  const set = (stop) => {
    paused = stop; goal = stop ? 0 : 1;
    if (toggle) { toggle.setAttribute('aria-pressed', String(stop)); toggle.textContent = stop ? 'Start the animation' : 'Stop the animation'; }
    try { sessionStorage.setItem('motion', stop ? 'stopped' : 'on'); } catch {}
    run();
  };
  set(paused);
  if (toggle) { toggle.hidden = false; toggle.addEventListener('click', () => set(!paused)); }
  const onRings = (e) => {
    if (e.target !== plate && e.target !== canvas && !e.target.matches('.plate-text, .plate-foot, .affils, .object-slot')) return false;
    const s = slot.getBoundingClientRect(), r = Math.min(s.width, s.height) / 2 * 0.92;
    return Math.hypot(e.clientX - (s.left + s.width / 2), e.clientY - (s.top + s.height / 2)) < r;
  };
  plate.addEventListener('click', (e) => { if (onRings(e) && !String(getSelection())) set(!paused); });
  plate.addEventListener('pointermove', (e) => plate.classList.toggle('on-rings', onRings(e)), { passive: true });
  plate.addEventListener('pointerleave', () => plate.classList.remove('on-rings'));
})();

// Figure 1: readout shows overall rates, or one year's under the pointer or arrow keys
(() => {
  const fig = document.getElementById('eid');
  if (!fig) return;
  const data = JSON.parse(fig.querySelector('.chart-data').textContent);
  const plot = fig.querySelector('.chart-plot');
  const when = fig.querySelector('.ro-when');
  const keys = Object.keys(data.series);
  const n = data.series[keys[0]].length;
  const vals = {}, dots = {};
  const guide = document.createElement('span');
  guide.className = 'chart-guide'; guide.hidden = true; plot.append(guide);
  for (const k of keys) {
    vals[k] = fig.querySelector(`b[data-net="${k}"]`);
    const d = document.createElement('span');
    d.className = `chart-dot is-${k}`; d.hidden = true; plot.append(d); dots[k] = d;
  }
  let at = -1;
  const show = (i) => {
    at = i;
    guide.hidden = i < 0;
    when.textContent = i < 0 ? 'Overall, 2011–2025' : String(data.start + i);
    for (const k of keys) {
      const v = i < 0 ? data.overall[k] : data.series[k][i];
      vals[k].textContent = v == null ? 'no data' : v.toFixed(3);
      dots[k].hidden = i < 0 || v == null;
      if (i >= 0 && v != null) { dots[k].style.setProperty('--x', `${(i / (n - 1)) * 100}%`); dots[k].style.setProperty('--y', `${(1 - v / data.ymax) * 100}%`); }
    }
    if (i >= 0) guide.style.setProperty('--x', `${(i / (n - 1)) * 100}%`);
  };
  // first view: lines draw 2011-2025 with the readout following, then return to the overall rates
  const svg = plot.querySelector('svg'), ends = [...plot.querySelectorAll('.chart-end')];
  const endAt = ends.map((e) => parseFloat(e.style.getPropertyValue('--x')) / 100 * (n - 1));
  let drawing = 0, settle = 0;
  const finish = () => {
    if (!fig.classList.contains('is-drawing')) return;
    cancelAnimationFrame(drawing); clearTimeout(settle);
    fig.classList.remove('is-drawing'); svg.style.clipPath = ''; ends.forEach((e) => { e.style.opacity = ''; });
    show(-1);
  };
  const tip = (f) => {
    const i = Math.min(n - 2, Math.floor(f)), fr = f - i, y = Math.round(f);
    when.textContent = String(data.start + y);
    for (const k of keys) {
      const s = data.series[k], a = s[i], b = s[i + 1];
      vals[k].textContent = s[y] == null ? 'no data' : s[y].toFixed(3);
      const v = a == null ? null : b == null ? (fr < 0.02 ? a : null) : a + (b - a) * fr;
      dots[k].hidden = v == null;
      if (v != null) { dots[k].style.setProperty('--x', `${(f / (n - 1)) * 100}%`); dots[k].style.setProperty('--y', `${(1 - v / data.ymax) * 100}%`); }
    }
    svg.style.clipPath = `inset(-12px ${100 - (f / (n - 1)) * 100}% -12px -12px)`;
    ends.forEach((e, j) => { e.style.opacity = f >= endAt[j] - 0.01 ? '1' : '0'; });
  };
  if (!calm && 'IntersectionObserver' in window) {
    fig.classList.add('is-drawing'); tip(0); show(-1); svg.style.clipPath = 'inset(-12px 100% -12px -12px)';
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), span = 2600;
      const step = (now) => {
        const x = Math.min(1, (now - t0) / span), e = x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        tip(e * (n - 1));
        if (x < 1) drawing = requestAnimationFrame(step); else settle = setTimeout(finish, 900);
      };
      drawing = requestAnimationFrame(step);
    }, { threshold: 0.55 });
    io.observe(plot);
  }
  const year = (e) => { const r = plot.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))); };
  plot.addEventListener('pointermove', (e) => { finish(); const i = year(e); if (i !== at) show(i); });
  plot.addEventListener('pointerdown', (e) => { finish(); show(year(e)); });
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); });
  plot.addEventListener('blur', () => show(-1));
  plot.addEventListener('focus', finish);
  plot.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); show(at < 0 ? (step > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, at + step))); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); show(e.key === 'Home' ? 0 : n - 1); }
    else if (e.key === 'Escape') show(-1);
  });
})();

// Background line figures, canvas[data-fig]:
//   eid   Figure 1's yearly rates, drawing in and clearing
//   db    one city's record, 53 years x 14 variables; ranked-choice voting is uncoded before 2011
//   story five story frames with progress bars and a ball's arc across them
// Animate only on screen; one finished frame under reduced motion.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cs = getComputedStyle(document.documentElement);
  const ink = cs.getPropertyValue('--ink').trim() || '#eceef1';
  const muted = cs.getPropertyValue('--muted').trim() || '#a0a6af';
  const red = cs.getPropertyValue('--signal').trim() || '#ef4057';
  const EID = {
    fox: [0.293, 0.468, 0.524, 0.305, 0.217, 0.222, 0.342, 0.454, 0.507, 0.448, 0.536, 0.601, 0.307, 0.314, 0.524],
    msnbc: [0.125, 0.168, 0.177, 0.084, 0.088, 0.081, 0.052, 0.056, 0.044, 0.024, 0.131, 0.079, 0.137],
    cnn: [0.047, 0.046, 0.019, 0.027, 0.016, 0.035, 0.046, 0.036, 0.038, 0.042, 0.106, 0.096, 0.059, 0.040, 0.015],
  };
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  function eid(ctx, w, h, t) {
    const T = 9, k = t % T;
    let from = 0, to;
    if (k < 2.4) to = ease(k / 2.4); else if (k < 7.6) to = 1; else { to = 1; from = ease((k - 7.6) / 0.9); }
    if (calm) { from = 0; to = 1; }
    const pad = Math.max(2, h * 0.08), lw = h > 40 ? 1.75 : 1.35;
    const X = (i) => pad + (i / 14) * (w - 2 * pad), Y = (v) => h - pad - (v / 0.65) * (h - 2 * pad);
    for (const [key, col] of [['cnn', muted], ['msnbc', ink], ['fox', red]]) {
      const s = EID[key], last = s.length - 1;
      const a = from * 14, b = Math.min(to * 14, last);
      if (b <= a) continue;
      const at = (f) => { const i = Math.min(Math.floor(f), last - 1), r = f - i; return [X(i + r), Y(s[i] + (s[i + 1] - s[i]) * r)]; };
      ctx.beginPath(); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = col;
      let [x, y] = at(a); ctx.moveTo(x, y);
      for (let i = Math.ceil(a); i < b; i++) ctx.lineTo(X(i), Y(s[i]));
      [x, y] = at(b); ctx.lineTo(x, y); ctx.stroke();
      if (key === 'fox' && to < 1 && !calm) { ctx.fillStyle = red; ctx.beginPath(); ctx.arc(x, y, lw * 1.6, 0, 7); ctx.fill(); }
    }
  }

  const COLS = 53, ROWS = 14, N = COLS * ROWS, PASS = 3.8;
  const passes = new Map();
  const pass = (n) => {
    if (!passes.has(n)) {
      const r = rng(n * 7919 + 17), key = new Float32Array(N), gap = new Uint8Array(N);
      for (let i = 0; i < N; i++) { key[i] = (Math.floor(i / ROWS) / COLS) * 0.75 + r() * 0.25; gap[i] = i % ROWS === ROWS - 1 && Math.floor(i / ROWS) < 37 ? 1 : 0; }
      passes.set(n, { key, gap }); if (passes.size > 4) passes.delete(passes.keys().next().value);
    }
    return passes.get(n);
  };
  function db(ctx, w, h, t) {
    const n = Math.floor(t / PASS), k = t - n * PASS, { key, gap } = pass(calm ? 3 : n);
    const fill = calm ? 1.2 : k / 2.5, out = calm ? 0 : k < 3.2 ? 0 : (k - 3.2) / 0.6, fade = 1 - ease(out);
    const g = h / ROWS >= 4 ? 1 : 0, cw = (w - g * (COLS - 1)) / COLS, ch = (h - g * (ROWS - 1)) / ROWS;
    const cell = (i) => { const c = Math.floor(i / ROWS), r = i % ROWS; ctx.fillRect(c * (cw + g), r * (ch + g), g ? cw : cw + 0.4, g ? ch : ch + 0.4); };
    ctx.fillStyle = rgba(ink, 0.09);
    if (!g) ctx.fillRect(0, 0, w, h); else for (let i = 0; i < N; i++) cell(i);
    for (let i = 0; i < N; i++) {
      if (gap[i] || key[i] > fill) continue;
      const age = (fill - key[i]) * 2.5;   // seconds since the cell filled
      const a = 0.4 + 0.55 * Math.max(0, 1 - age / 0.45);
      ctx.fillStyle = rgba(ink, a * fade); cell(i);
    }
  }

  function story(ctx, w, h, t) {
    const F = 5, D = 1.5, L = F * D, gap = Math.max(3, h * 0.08);
    const fw = Math.min((w - gap * (F - 1)) / F, h * 9 / 16), fh = h, span = fw * F + gap * (F - 1);
    const u = calm ? 0.999 : (t % L) / L, cur = Math.min(F - 1, Math.floor(u * F)), prog = u * F - cur;
    const bar = Math.max(1.5, h * 0.04), inset = Math.max(1.5, fw * 0.1);
    for (let i = 0; i < F; i++) {
      const x = i * (fw + gap);
      ctx.fillStyle = rgba(ink, i === cur && !calm ? 0.13 : 0.06); ctx.fillRect(x, 0, fw, fh);
      ctx.fillStyle = rgba(ink, 0.22); ctx.fillRect(x + inset, inset, fw - 2 * inset, bar);
      const p = calm ? 1 : i < cur ? 1 : i === cur ? prog : 0;
      if (p > 0) { ctx.fillStyle = ink; ctx.fillRect(x + inset, inset, (fw - 2 * inset) * p, bar); }
    }
    // ball arc across the frames, with a short trail
    const r = Math.max(1.4, fw * 0.085), lo = fh * 0.86, hi = fh * 0.3;
    const pos = (v) => [fw * 0.25 + v * (span - fw * 0.5), lo - (lo - hi) * 4 * v * (1 - v)];
    const trail = calm ? 11 : 7, step = calm ? 0.1 : 0.03;
    for (let j = trail - 1; j >= 0; j--) {
      const v = calm ? j * step : u - j * step; if (v < 0) continue;
      const [x, y] = pos(v); ctx.fillStyle = rgba(ink, calm ? 0.85 : j === 0 ? 1 : 0.5 * (1 - j / trail));
      ctx.beginPath(); ctx.arc(x, y, j === 0 || calm ? r : r * 0.8, 0, 7); ctx.fill();
    }
  }

  const draw = { eid, db, story };
  for (const cv of document.querySelectorAll('canvas[data-fig]')) {
    const ctx = cv.getContext('2d'), fn = draw[cv.dataset.fig];
    let w = 0, h = 0, raf = 0, on = false, start = 0, t = 0;
    const size = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      w = r.width; h = r.height; cv.width = Math.round(w * d); cv.height = Math.round(h * d); ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const paint = () => { ctx.clearRect(0, 0, w, h); fn(ctx, w, h, t); };
    const loop = (now) => { if (!start) start = now - t * 1000; t = (now - start) / 1000; paint(); raf = on ? requestAnimationFrame(loop) : 0; };
    const run = () => { cancelAnimationFrame(raf); raf = 0; start = 0; if (on && !calm && !document.hidden) raf = requestAnimationFrame(loop); };
    new ResizeObserver(() => { size(); paint(); }).observe(cv);
    if (!calm) {
      new IntersectionObserver(([e]) => { on = e.isIntersecting; run(); }).observe(cv);
      document.addEventListener('visibilitychange', run);
    }
  }
})();

// Figure 2: one dot per data point. Cities x years on the floor, one layer per variable; the top layer,
// ranked-choice voting, covers 2011-2026 only. Builds bottom-up the first time it is in view; still under reduced motion.
(() => {
  const canvas = document.getElementById('dataset');
  if (!canvas) return;
  const ctx = canvas.getContext('2d'), wrap = canvas.parentElement;
  if (!ctx) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CITIES = 3981, YEARS = 53, VARS = 14, RCV_FROM = 37;   // year index 37 = 2011
  const SIDE = 0.38, TALL = 0.26, TOP = 0.06, MID = 0.45;      // canvas widths
  const COS = Math.cos(Math.PI / 6), SIN = 0.5;
  const cs = getComputedStyle(document.documentElement);
  const rgb = (name, fallback) => { const n = parseInt((cs.getPropertyValue(name).trim() || fallback).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const TONES = [rgb('--ink', '#eceef1'), [96, 103, 113]];    // alternate layers
  const RULE = cs.getPropertyValue('--muted').trim() || '#a0a6af';
  // x = city, z = year, y = layer, each 0-1 -> canvas widths
  const place = (x, z, y) => [MID + (x - z) * COS * SIDE, TOP + TALL + (x + z) * SIN * SIDE - y * TALL];
  const EDGES = [   // label order in the HTML: cities, years, variables
    { a: place(0, 1, 0), b: place(1, 1, 0), out: [-SIN, COS] },
    { a: place(1, 1, 0), b: place(1, 0, 0), out: [SIN, COS] },
    { a: place(1, 0, 0), b: place(1, 0, 1), out: [1, 0] },
  ];
  const LINE = 0.03, TICK = 0.008, LABEL = [0.062, 0.062, 0.048];
  const labels = wrap.querySelectorAll('.dataset-label');
  let job = 0, drawnAt = 0;

  const draw = (animate) => {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(canvas.clientWidth * scale), H = Math.round(canvas.clientHeight * scale);
    if (!W || !H) return;
    const run = ++job;
    drawnAt = canvas.clientWidth;
    canvas.width = W; canvas.height = H;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const octx = off.getContext('2d'), img = octx.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    const count = new Uint16Array(W * H);
    // per-dot opacity set so one layer covers about 75% of its area at this canvas size
    const area = 2 * COS * SIN * (SIDE * W) ** 2, mark = 1 - Math.pow(0.25, area / (CITIES * YEARS));
    const cover = new Uint8Array(64);
    for (let n = 0; n < 64; n++) cover[n] = Math.round(255 * (1 - Math.pow(1 - mark, n)));
    let seed = 2463534242;
    const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
    // each variable is a slab one fourteenth of the block's height, painted over the slabs below it
    const addLayer = (v) => {
      let lo = H, hi = 0;
      for (let year = v === VARS - 1 ? RCV_FROM : 0; year < YEARS; year++) {
        for (let city = 0; city < CITIES; city++) {
          const [u, w] = place((city + rand()) / CITIES, (year + rand()) / YEARS, (v + rand()) / VARS);
          const row = Math.floor(w * W), col = Math.floor(u * W);
          if (row < 0 || row >= H || col < 0 || col >= W) continue;
          count[row * W + col]++;
          if (row < lo) lo = row; if (row > hi) hi = row;
        }
      }
      if (hi < lo) return;
      const [r, g, b] = TONES[v & 1], tone = (b << 16) | (g << 8) | r;
      for (let p = lo * W, end = (hi + 1) * W; p < end; p++) {
        const n = count[p];
        px[p] = n ? ((cover[Math.min(n, 63)] << 24) | tone) >>> 0 : 0;
        count[p] = 0;
      }
      octx.putImageData(img, 0, 0, 0, lo, W, hi - lo + 1);
      ctx.drawImage(off, 0, lo, W, hi - lo + 1, 0, lo, W, hi - lo + 1);
    };
    ctx.strokeStyle = RULE; ctx.globalAlpha = 0.7; ctx.lineWidth = scale;
    ctx.beginPath();
    EDGES.forEach(({ a: p0, b: p1, out }) => {
      const at = (q, d) => [(q[0] + out[0] * d) * W, (q[1] + out[1] * d) * W];
      ctx.moveTo(...at(p0, LINE)); ctx.lineTo(...at(p1, LINE));
      for (const q of [p0, p1]) { ctx.moveTo(...at(q, LINE - TICK)); ctx.lineTo(...at(q, LINE + TICK)); }
    });
    ctx.stroke(); ctx.globalAlpha = 1;
    EDGES.forEach(({ a, b, out }, k) => {
      const label = labels[k];
      if (!label) return;
      const mid = [(a[0] + b[0]) / 2 + out[0] * LABEL[k], (a[1] + b[1]) / 2 + out[1] * LABEL[k]];
      label.style.left = (mid[0] * 100).toFixed(2) + '%';
      label.style.top = (mid[1] * 100 * canvas.clientWidth / canvas.clientHeight).toFixed(2) + '%';
    });
    wrap.classList.add('is-drawn');
    if (!animate) { for (let v = 0; v < VARS; v++) addLayer(v); return; }
    let v = 0;
    const step = () => { if (run !== job) return; addLayer(v++); if (v < VARS) setTimeout(step, 110); };
    step();
  };

  if (calm || !('IntersectionObserver' in window)) draw(false);
  else {
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { io.disconnect(); draw(true); } }, { threshold: 0.4 });
    io.observe(canvas);
  }
  let wait = 0;
  new ResizeObserver(() => {
    if (!drawnAt || canvas.clientWidth === drawnAt) return;
    clearTimeout(wait); wait = setTimeout(() => draw(false), 200);
  }).observe(canvas);
})();
