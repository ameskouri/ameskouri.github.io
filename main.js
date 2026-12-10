// Adam Meskouri: the script behind the first screen's object. The page reads in full without it.

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The pointer, as an offset from the middle of the window (-0.5 to 0.5 each way). The object turns toward it.
const pointer = { x: 0, y: 0 };
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = 0.5 - e.clientY / innerHeight; }, { passive: true });
}

// The object on the plate: a polished silver armillary under studio light, ray-marched on the GPU and drawn into
// the space the stylesheet leaves for it (.object-slot). It turns slowly, leans
// toward the pointer, stops off screen and in hidden tabs, has a pause switch (remembered), and holds still
// under reduced motion. Without WebGL 2 the plate keeps its plain dark ground.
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
uniform vec2 res;       // drawing buffer, in pixels
uniform vec3 slot;      // centre of the object's space (pixels from the lower left) and its radius
uniform vec2 lean;
uniform float time;
out vec4 color;
const vec3 GROUND = vec3(0.027, 0.035, 0.055);

mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

// a flat band bent into a ring of radius R in the xz plane: a rounded rectangle swept around the circle
float band(vec3 p, float R, vec2 hs) {
  vec2 q = vec2(length(p.xz) - R, p.y);
  return length(max(abs(q) - hs, 0.0)) + min(max(abs(q).x - hs.x, abs(q).y - hs.y), 0.0) - 0.008;
}

// the scene: returns the distance, and in m which material was hit (0 metal, 1 the signal core)
float scene(vec3 p, out float m) {
  m = 0.0;
  float t = time;
  // armillary: three nested bands, each turning on its own axis, inside a fixed meridian, around a small core
  float d = band(rotX(0.35 + t * 0.13) * rotZ(0.6) * p, 1.42, vec2(0.022, 0.075));
  d = min(d, band(rotZ(1.1 + t * 0.1) * rotX(1.3) * p, 1.17, vec2(0.022, 0.07)));
  d = min(d, band(rotX(-0.9 - t * 0.17) * rotY(t * 0.06) * p, 0.93, vec2(0.022, 0.065)));
  d = min(d, band(rotZ(-0.4) * rotX(1.5708) * p, 1.62, vec2(0.018, 0.04)));
  float core = length(p) - 0.3;
  if (core < d) { m = 1.0; return core; }
  return d;
}
float scene(vec3 p) { float m; return scene(p, m); }

vec3 normalAt(vec3 p) {
  const vec2 k = vec2(1.0, -1.0) * 0.0008;
  return normalize(k.xyy * scene(p + k.xyy) + k.yyx * scene(p + k.yyx) + k.yxy * scene(p + k.yxy) + k.xxx * scene(p + k.xxx));
}

// the studio, as the metal sees it: a dark room with a large softbox above and to the left, a tall strip light
// on the right, a thin rim light behind on the left, and a faint horizon where the floor meets the dark
float panel(vec2 at, vec2 centre, vec2 size) {
  vec2 q = abs(at - centre) / size;
  return smoothstep(1.0, 0.75, q.x) * smoothstep(1.0, 0.8, q.y);
}
vec3 studio(vec3 d) {
  vec2 at = vec2(atan(d.x, d.z), asin(clamp(d.y, -1.0, 1.0)));
  // the room: a soft glow overhead, a dim grey floor, and a bright band where the two meet
  vec3 c = vec3(0.012, 0.014, 0.019) + vec3(0.05, 0.055, 0.065) * smoothstep(0.05, -0.6, at.y);
  c += vec3(0.42, 0.45, 0.52) * smoothstep(0.3, 1.3, at.y);
  c += vec3(0.38, 0.41, 0.48) * exp(-abs(at.y + 0.03) * 11.0);
  // the lights: a large softbox above left, a strip on the right, a rim behind left, a broad fill behind the camera
  c += vec3(1.0, 0.98, 0.95) * 2.4 * panel(at, vec2(-0.8, 0.62), vec2(0.85, 0.42)) * (0.45 + 0.55 * smoothstep(0.2, 1.0, at.y));
  c += vec3(0.8, 0.87, 1.0) * 2.2 * panel(at, vec2(1.3, 0.15), vec2(0.11, 0.7));
  c += vec3(0.92, 0.95, 1.0) * 1.6 * panel(at, vec2(-2.3, 0.1), vec2(0.09, 0.6));
  c += vec3(0.55, 0.6, 0.7) * 0.32 * panel(at, vec2(0.15, 0.1), vec2(0.9, 0.55));
  c += vec3(0.6, 0.65, 0.75) * 0.7 * panel(at, vec2(2.55, 0.5), vec2(0.4, 0.22));
  return c;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = (frag - slot.xy) / slot.z;
  vec3 bg = GROUND * (1.0 + 0.5 * exp(-dot(uv, uv) * 0.9));   // a faint pool of light behind the object
  vec3 ro = vec3(0.0, 0.0, 4.6);
  vec3 rd = normalize(vec3(uv * 0.4, -1.0));
  mat3 turn = rotY(lean.x * 0.6) * rotX(-lean.y * 0.4);
  ro = turn * ro; rd = turn * rd;
  // skip the march for rays that miss the object's bounding sphere
  float b = dot(ro, rd), c = dot(ro, ro) - 1.9 * 1.9, disc = b * b - c;
  vec3 col = bg;
  if (disc > 0.0) {
    // march, remembering where the ray passed closest to the surface (in pixels), so edges can be smoothed
    float pix = 0.4 / slot.z;
    float t = max(0.0, -b - sqrt(disc)), far = -b + sqrt(disc), m = 0.0;
    float near = 1e9, nearT = t;
    for (int i = 0; i < 120; i++) {
      float d = scene(ro + rd * t, m);
      float a = d / (t * pix);
      if (a < near) { near = a; nearT = t; }
      if (a < 0.02) break;
      t += d * 0.85;
      if (t > far) break;
    }
    float cover = clamp(1.0 - near, 0.0, 1.0);
    if (cover > 0.0) {
      t = nearT;
      vec3 p = ro + rd * t;
      scene(p, m);
      vec3 n = normalAt(p), v = -rd, r = reflect(rd, n);
      float nv = clamp(dot(n, v), 0.0, 1.0);
      float ao = clamp(scene(p + n * 0.08) / 0.08, 0.35, 1.0);
      vec3 key = normalize(vec3(-0.55, 0.75, 0.45));
      vec3 lit;
      // a little diffuse light so faces that reflect only the dark room still show their form
      vec3 fill = vec3(0.018, 0.021, 0.028) * (0.6 + 0.4 * n.y) + vec3(0.05, 0.05, 0.048) * clamp(dot(n, key), 0.0, 1.0);
      if (m > 0.5) {
        // the core: black lacquer, dark except for the studio's reflections
        float fres = 0.05 + 0.95 * pow(1.0 - nv, 5.0);
        lit = fill * ao * 0.6 + studio(r) * fres;
      } else {
        // polished silver: the studio reflected, a little darker head-on than at the edges
        vec3 f0 = vec3(0.86, 0.88, 0.92);
        vec3 fres = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0);
        lit = (studio(r) * fres + fill) * ao;
      }
      lit = 1.0 - exp(-lit * 1.35);   // a gentle tone curve so the highlights roll off
      col = mix(bg, lit, cover);
    }
  }
  col += (fract(sin(dot(frag, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  color = vec4(col, 1.0);
}`;

  const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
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
  const u = Object.fromEntries(['res', 'slot', 'lean', 'time'].map((n) => [n, gl.getUniformLocation(prog, n)]));

  // drawn as near the screen's own pixel density as a pixel budget allows, stepped down twice at most on a
  // device whose frames run long (typical gap over 90 frames past 24ms)
  const BUDGET = 3.6e6;
  let quality = 1, scale = 1;
  const size = () => {
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    scale = Math.max(0.5, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(BUDGET / area)) * quality);
    const w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(u.res, w, h);
    const box = canvas.getBoundingClientRect(), s = slot.getBoundingClientRect();
    const cx = (s.left + s.width / 2 - box.left) * (w / box.width), cy = h - (s.top + s.height / 2 - box.top) * (h / box.height);
    gl.uniform3f(u.slot, cx, cy, Math.min(s.width, s.height) / 2 * (w / box.width));
  };
  const gaps = [];
  let last = 0, steps = 0;
  const pace = (now) => {
    if (steps < 2 && last && now - last < 200) {
      gaps.push(now - last);
      if (gaps.length === 90) {
        gaps.sort((a, b) => a - b);
        if (gaps[45] > 24) { quality *= 0.75; steps++; size(); } else steps = 2;
        gaps.length = 0;
      }
    }
    last = now;
  };

  const lean = { x: 0, y: 0 };
  let clock = 12;   // open partway into the turn rather than at its zero
  const draw = () => { gl.uniform2f(u.lean, lean.x, lean.y); gl.uniform1f(u.time, clock); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const frame = (now) => {
    if (last && now - last < 200) clock += (now - last) / 1000;
    pace(now);
    lean.x += (pointer.x - lean.x) * 0.05; lean.y += (pointer.y - lean.y) * 0.05;
    draw();
  };
  size(); draw();
  canvas.classList.add('is-live');
  new ResizeObserver(() => { size(); draw(); }).observe(plate);
  if (document.fonts) document.fonts.ready.then(() => { size(); draw(); });
  if (calm) return;

  // the loop runs only while the plate is on screen, the tab is visible and the visitor hasn't paused it
  let raf = 0, visible = true, paused = false;
  const loop = (now) => { frame(now); raf = requestAnimationFrame(loop); };
  const run = () => { cancelAnimationFrame(raf); last = 0; if (visible && !paused && !document.hidden) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  const toggle = document.querySelector('.motion-toggle');
  const set = (on) => {
    paused = on;
    if (toggle) { toggle.setAttribute('aria-pressed', String(paused)); toggle.textContent = paused ? 'Play motion' : 'Pause motion'; }
    try { localStorage.setItem('motion', paused ? 'paused' : 'on'); } catch {}
    run();
  };
  let saved = null;
  try { saved = localStorage.getItem('motion'); } catch {}
  set(saved === 'paused');
  if (toggle) { toggle.hidden = false; toggle.addEventListener('click', () => set(!paused)); }
})();

// Figure 1: the readout above the chart shows the overall rates; moving along the chart, or the arrow keys, shows one year's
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
  const year = (e) => { const r = plot.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))); };
  plot.addEventListener('pointermove', (e) => { const i = year(e); if (i !== at) show(i); });
  plot.addEventListener('pointerdown', (e) => show(year(e)));
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); });
  plot.addEventListener('blur', () => show(-1));
  plot.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); show(at < 0 ? (step > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, at + step))); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); show(e.key === 'Home' ? 0 : n - 1); }
    else if (e.key === 'Escape') show(-1);
  });
})();
