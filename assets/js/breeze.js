/* ==========================================================================
   Modern Design Studio — a light breeze through a still photo

   <figure class="media"><img …><canvas data-breeze="assets/images/lyre/breeze/"></canvas></figure>

   The photo is taken apart and put back together as a small scene:
     house.webp    the house, sky and ground, with every plant taken away
     within.webp   branches, and the shaded leaves deeper inside the plants
     leaves.webp   the leaves and blades themselves; leaves.bin and blades.bin list where each one is
     edges.webp    outlines of the leaves, the inner foliage and the house
     light.webp    sun and shade on the walls and ground, as three layers of canopy
     sun.png       how dark full shade is, and where light falls
     sway.png      how far each branch travels, and what is in front
   Every leaf hangs from its own stalk and swings, nods, twists and catches the light by
   itself; every blade of grass bends from its own root. Shadows are three layers that slide
   over each other, so patches of sun open, close, merge and part. The wind is never the
   same twice: it starts somewhere new on each visit, with calm spells, gusts and passing cloud.
   The photo stays underneath, and is all that shows where this can't run.

   Change the feel here:
   ========================================================================== */

(() => {
  const STRENGTH = 1;     // 0.6 = barely there, 1 = light breeze, 1.5 = windy
  const CROSSING = 2.9;   // seconds a gust takes to cross the photo, left to right (4 at most)

  const PHOTO_W = 2016;
  const PHOTO_H = 1512;
  const MAX_PIXELS = 2.5e6;

  const canvas = document.querySelector("canvas[data-breeze]");
  const lite = window.matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData);
  if (!canvas || lite) return;

  /* ---------- Wind ---------- */
  const STEP = 1 / 60;
  const hash = (i) => {
    let n = Math.imul(i + 4096, 1597334677) >>> 0;
    n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0;
    return ((n ^ (n >>> 13)) >>> 8) / 16777215;
  };
  const ease = (f) => f * f * f * (f * (f * 6 - 15) + 10);
  const wander = (x) => { const i = Math.floor(x), f = ease(x - i); return hash(i) * (1 - f) + hash(i + 1) * f; };
  const drift = (x, y, z) => {                                  // smooth noise over the photo and over time
    const a = Math.floor(x), b = Math.floor(y), u = ease(x - a), v = ease(y - b);
    const at = (i, j) => wander(z + hash(i * 57 + j * 131) * 900);
    return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v;
  };

  const KEPT = 260;                                             // the last few seconds of wind, one reading a step
  const gusts = new Float32Array(KEPT).fill(0);
  let newest = 0;
  const gustAt = (ago) => {
    const back = Math.min(KEPT - 2, ago / STEP), i = Math.floor(back), f = back - i;
    return gusts[(newest - i + KEPT * 2) % KEPT] * (1 - f) + gusts[(newest - i - 1 + KEPT * 2) % KEPT] * f;
  };
  const gustNow = (time) => {                                   // calm spells and busy spells, with gusts of every length and strength
    const busy = wander(time / 8.5 + 40);
    const g = Math.min(1, Math.max(0, (wander(time / 2.1) - 0.5 + 0.24 * busy) / 0.5));
    return (0.24 + 0.18 * busy + (0.36 + 0.62 * busy) * g * g * (3 - 2 * g)) * (0.75 + 0.5 * wander(time / 0.7 + 300));
  };
  const blow = (time) => {
    newest = (newest + 1) % KEPT;
    gusts[newest] = gustNow(time);
  };
  const cloud = (time) => {                                     // mostly clear, now and then a thin cloud crosses the sun
    const v = Math.min(1, Math.max(0, (wander(time / 7.5 + 9000) - 0.66) / 0.26));
    return 0.62 * v * v * (3 - 2 * v) + 0.22 * (wander(time / 1.9 + 9500) - 0.5);
  };
  let begin = 0;                                                // each visit starts at a new moment, just before a gust
  for (let i = 0; i < 400; i += 1) {
    begin = 20 + Math.random() * 6000;
    if (gustNow(begin) < 0.45 && gustNow(begin + 1.8) > 0.75 && cloud(begin + 1) < 0.2) break;
  }

  /* ---------- Branches: a grid of springs that carries everything growing nearby ---------- */
  const COLS = 48, ROWS = 36, NODES = COLS * ROWS;
  const node = { at: new Float32Array(NODES), speed: new Float32Array(NODES), dx: new Float32Array(NODES), dy: new Float32Array(NODES), pull: new Float32Array(NODES) };
  const air = new Float32Array(NODES * 4);                      // x and y of the branch, the gust, a slow play of light
  for (let i = 0; i < NODES; i += 1) {
    const x = ((i % COLS) + 0.5) / COLS, y = (Math.floor(i / COLS) + 0.5) / ROWS;
    const out = Math.min(1, Math.abs(x * PHOTO_W - 222) / 330);  // near the trunk a branch swings sideways, further out it nods
    const angle = x < 0.4 ? 0.25 + 1.05 * out * out : 0.35 + 0.8 * drift(x * 5, y * 4, 7);
    node.dx[i] = Math.cos(angle);
    node.dy[i] = Math.sin(angle);
    node.pull[i] = (2 * Math.PI * (0.42 + 0.3 * drift(x * 4 + 9, y * 3, 3))) ** 2;
  }
  const swayBranches = (time) => {
    for (let i = 0; i < NODES; i += 1) {
      const c = i % COLS, r = Math.floor(i / COLS), gust = gustAt((c / COLS) * CROSSING);
      const push = gust * (0.3 + 1.7 * (drift(c / 3.4 - time * 0.8, r / 3.4, time * 0.5) - 0.32));   // eddies travel with the wind
      node.speed[i] += STEP * (node.pull[i] * (push - node.at[i]) - 0.34 * Math.sqrt(node.pull[i]) * node.speed[i]);
      node.at[i] += STEP * node.speed[i];
      air[i * 4] = node.at[i] * node.dx[i];
      air[i * 4 + 1] = node.at[i] * node.dy[i];
      air[i * 4 + 2] = gust;
      air[i * 4 + 3] = drift(c / 2.2 + 40, r / 2.2, time * 0.8);
    }
  };
  const branchAt = (x, y, k) => {
    const u = Math.min(COLS - 1.001, Math.max(0, (x / PHOTO_W) * COLS - 0.5)), v = Math.min(ROWS - 1.001, Math.max(0, (y / PHOTO_H) * ROWS - 0.5));
    const a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, i = (b * COLS + a) * 4 + k, down = COLS * 4;
    return (air[i] * (1 - f) + air[i + 4] * f) * (1 - g) + (air[i + down] * (1 - f) + air[i + down + 4] * f) * g;
  };

  /* ---------- Leaves: each on four springs of its own ---------- */
  const MOVES = 4;                                              // twig, swing, nod, twist
  const KINDS = [                                               // how freely each kind moves in those four ways
    [2.6, 0.13, 0.36, 0.36],                                    // the small tree in front
    [1.9, 0.12, 0.26, 0.26],                                    // the oak, and the trees behind
    [2.2, 0.13, 0.35, 0.32],                                    // shrubs in the shade
    [2.5, 0.11, 0.38, 0.30]                                     // the bright shrub
  ];
  const PACE = [1.05, 1.4, 1.15, 2.2];                           // swings a second
  const LOOSE = 2;                                              // spare leaves that now and then come down from the oak
  let leaves = null;
  const readLeaves = (buffer) => {
    const data = new DataView(buffer), count = data.getUint16(4, true), rays = data.getUint16(6, true), size = 16 + rays, room = count + LOOSE;
    const l = { count, rays, x: [], y: [], ax: [], ay: [], kind: [], front: [], far: [], hang: [], whole: [], r: [], rim: [], falls: [], at: new Float32Array(room * MOVES), before: new Float32Array(room * MOVES), speed: new Float32Array(room * MOVES), pull: new Float32Array(room * MOVES), lean: new Float32Array(room), lively: new Float32Array(room), tx: new Float32Array(room), ty: new Float32Array(room) };
    for (let i = 0; i < count; i += 1) {
      const o = 8 + i * size;
      l.x.push(data.getUint16(o, true) / 16);
      l.y.push(data.getUint16(o + 2, true) / 16);
      l.ax.push(data.getInt16(o + 4, true) / 8);                 // where its stalk joins the twig
      l.ay.push(data.getInt16(o + 6, true) / 8);
      l.kind.push(data.getUint8(o + 8));
      l.front.push(data.getUint8(o + 9));
      l.far.push(data.getUint8(o + 10) / 20);
      l.hang.push((data.getUint8(o + 11) / 256) * 2 * Math.PI);  // which way it points from the stalk
      l.whole.push(data.getUint16(o + 12, true));                // pieces of the same leaf share a number, and move as one
      l.r.push(data.getUint8(o + 14) / 4);
      l.rim.push(Array.from({ length: rays }, (_, k) => data.getUint8(o + 16 + k) / 3.5));
      const id = l.whole[i], pace = Math.min(1.35, Math.max(0.75, Math.sqrt(15 / l.r[i]))) * (l.kind[i] === 1 ? 0.85 : 1);
      for (let m = 0; m < MOVES; m += 1) l.pull[i * MOVES + m] = (2 * Math.PI * PACE[m] * pace * (0.6 + 0.9 * hash(id * 7 + m + 50000))) ** 2;
      l.lean[i] = Math.sin(l.hang[i]) > 0 ? -1 : 1;              // which way a push from the left turns it
      l.lively[i] = 0.5 + 1.25 * hash(id + 70000) ** 3;          // most leaves barely stir, a few flutter
      const angle = 0.5 + 1.9 * hash(id + 90000);
      l.tx[i] = Math.cos(angle);
      l.ty[i] = Math.sin(angle);
    }
    const pieces = new Map();
    l.whole.forEach((w) => pieces.set(w, (pieces.get(w) || 0) + 1));
    const tidy = l.whole.map((_, i) => i).filter((i) => l.kind[i] === 0 && l.y[i] > 480 && l.y[i] < 780 && l.r[i] > 10 && l.r[i] < 16 && pieces.get(l.whole[i]) === 1);
    for (let n = 0; n < LOOSE && tidy.length; n += 1) {
      const from = tidy[Math.floor(Math.random() * tidy.length)];
      ["x", "y", "ax", "ay", "kind", "front", "hang", "r", "rim"].forEach((key) => l[key].push(l[key][from]));
      l.far.push(0);
      l.whole.push(60000 + n);
      l.falls.push({ at: -1, next: 5 + 7 * Math.random() + 11 * n, x: 0, turn: 0 });
      l.count += 1;
    }
    return l;
  };
  const swingLeaves = (time) => {
    const l = leaves;
    l.before.set(l.at);
    for (let i = 0; i < l.count; i += 1) {
      const gust = (0.5 + branchAt(l.x[i], l.y[i], 3)) * gustAt(((l.x[i] + l.ax[i]) / PHOTO_W) * CROSSING + 0.3 * hash(l.whole[i] + 1000)), free = KINDS[l.kind[i]], id = hash(l.whole[i] + 7000) * 5000;
      for (let m = 0; m < MOVES; m += 1) {
        const j = i * MOVES + m, w = Math.sqrt(l.pull[j]);
        const own = 2 * wander(id + m * 1300 + time * (m === 3 ? 3 : 1.9)) - 1;
        const push = gust * free[m] * (m ? l.lively[i] : 1) * (m === 1 ? 0.45 * l.lean[i] + 1.25 * own : m === 2 ? 0.3 + 1.1 * own : m === 0 ? 0.2 + 1.1 * own : 1.2 * own);
        l.speed[j] += STEP * (l.pull[j] * (push - l.at[j]) - 0.62 * w * l.speed[j]);
        l.at[j] += STEP * l.speed[j];
      }
    }
  };

  /* ---------- Blades of the yuccas, grasses and lawn ---------- */
  const readBlades = (buffer) => {                              // a ribbon for each blade, from its root to its tip
    const data = new DataView(buffer), count = data.getUint16(4, true), points = [], faces = [];
    let o = 8;
    for (let i = 0; i < count; i += 1) {
      const kind = data.getUint8(o), n = data.getUint8(o + 1), plant = data.getUint16(o + 2, true), line = [];
      o += 4;
      for (let k = 0; k < n; k += 1, o += 5) line.push([data.getInt16(o, true) / 16, data.getInt16(o + 2, true) / 16, data.getUint8(o + 4) / 20]);
      line.forEach(([x, y, half], k) => {
        const a = line[Math.max(0, k - 1)], b = line[Math.min(n - 1, k + 1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, wide = half + 1;
        const nx = (-(b[1] - a[1]) / long) * wide, ny = ((b[0] - a[0]) / long) * wide, first = points.length / 10;
        [-1, 1].forEach((side) => points.push(x + nx * side, y + ny * side, line[0][0], line[0][1], k / (n - 1), side, wide, i, kind, plant));
        if (k) faces.push(first - 2, first - 1, first, first, first - 1, first + 1);
      });
    }
    return { points: new Float32Array(points), faces: new Uint32Array(faces) };
  };

  /* ---------- Drawing ---------- */
  const shared = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D house, within, leaves, edges, light, sway, sun, air, still, live;
  uniform vec2 origin, view, veil; uniform float scale, strength, time, wake;
  const vec2 size = vec2(${PHOTO_W}., ${PHOTO_H}.);`;
  const here = `vec2 here() { return origin + vec2(gl_FragCoord.x, view.y - gl_FragCoord.y) * scale; }`;

  const chance = `
  float hash(ivec2 p) { uvec2 q = uvec2(p + 4096); uint n = q.x * 1597334677u ^ q.y * 3812015801u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777215.; }
  float noise(vec2 p) {
    ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), f.x), f.y);
  }`;

  // Sunlight through three layers of canopy. Each sways its own way, so gaps open, close, merge and part.
  const daylight = `${chance}
  float gap(vec2 uv, float layer) { return texture(light, vec2(uv.x, (clamp(uv.y, .002, .998) + layer) / 3.)).r; }
  float cloud(vec2 p) { return wake * mix(veil.x, veil.y, p.x / size.x); }
  float daylight(vec2 p) {
    vec2 uv = p / size, s = texture(sun, uv).rg;
    if (s.g < .01) return 1.;
    vec4 a = texture(air, uv), b = texture(air, uv * 2.3 + .17), c = texture(air, uv * 1.6 + .55), d = texture(air, uv * 4.7 + .4);
    vec2 flat_ = vec2(1., mix(1., .5, smoothstep(860., 960., p.y)));                      // lying shadows are foreshortened
    vec2 q = p / 58., play = vec2(noise(q + vec2(0., time * .85)), noise(q.yx + vec2(time * .7, 70.))) - .5, dance = vec2(play.x, play.y * .6) * (.6 + a.z);   // leaves trembling overhead
    vec2 one = strength * flat_ * (11. * a.xy + 9. * dance) / size, two = strength * flat_ * (17. * b.xy - 7. * dance.yx) / size, three = strength * flat_ * (13. * c.xy + 3.5 * d.yx + 5. * dance.yx) / size;
    float was = gap(uv, 0.) * gap(uv, 1.) * gap(uv, 2.), now = gap(uv - one, 0.) * gap(uv - two, 1.) * gap(uv - three, 2.);
    float busy = min(1., strength * (.25 + a.z * 1.4));
    vec2 spot = mat2(.82, .57, -.57, .82) * (p + 120. * play) / vec2(165., 120.) - vec2(time * .22, 0.), other = uv + vec2(.034, .021) - two, over = uv - vec2(.041, .017) - three;   // bent and turned, so patches never line up
    float open_ = smoothstep(.46, .82, noise(spot + vec2(0., time * .3))), shut = smoothstep(.46, .82, noise(spot * 1.13 + vec2(40., -time * .27)));
    now = 1. - (1. - now) * (1. - gap(other, 0.) * gap(other, 1.) * gap(other, 2.) * open_ * .7 * busy);   // a new gap: sun from a little further along
    now *= mix(1., gap(over, 0.) * gap(over, 1.) * gap(over, 2.), shut * .7 * busy);                       // and a branch leaning across the light
    now = mix(was, now, wake) * (1. - .8 * cloud(p));
    return mix(1., (s.r + (1. - s.r) * now) / (s.r + (1. - s.r) * was), s.g);
  }
  vec3 dimmed(vec3 c, vec2 p) { return c * (1. - cloud(p) * (.05 + .3 * smoothstep(.2, .7, dot(c, vec3(.3, .59, .11))) * (1. - .9 * texture(sun, p / size).g))); }`;

  const sceneVertex = `#version 300 es
  void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

  const sceneFragment = `${shared}
  ${here}
  ${daylight}
  out vec4 color;
  float inside(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {        // soft-edged window pane
    vec4 s = vec4(p.x - a.x, b.x - p.x, p.y - mix(a.y, b.y, (p.x - a.x) / (b.x - a.x)), mix(d.y, c.y, (p.x - a.x) / (b.x - a.x)) - p.y);
    return smoothstep(2., 12., min(min(s.x, s.y), min(s.z, s.w)));
  }

  void main() {
    vec2 p = here(), uv = p / size;
    vec3 m = texture(sway, uv).rgb;
    vec4 near = texture(air, uv), far = texture(air, uv * 2.3 + .17), fine = texture(air, uv * 4.7 + .4);

    vec2 from = p;
    // Reflected trees stir in the upstairs windows
    float glass = max(inside(p, vec2(1016, 120), vec2(1183, 122), vec2(1183, 346), vec2(1016, 318)), inside(p, vec2(1203, 143), vec2(1386, 224), vec2(1386, 382), vec2(1203, 352)));
    from += glass * strength * (1.8 * far.xy + 1.6 * fine.xy);
    vec3 c = texture(house, from / size).rgb;

    c = dimmed(c, p) * daylight(p);

    // Inside the trees: branches, and leaves in shade
    vec2 q = p - m.r * 10. * strength * near.xy;
    float a = texture(edges, q / size).g * mix(1. - texture(edges, uv).b, 1., texture(sway, q / size).g);
    color = vec4(mix(c, dimmed(texture(within, q / size).rgb, p) * mix(1., daylight(p), .6), a), 1.);
  }`;

  const leafVertex = `${shared}
  in vec4 corner;                                               // place on the leaf, how solid, which leaf
  out vec2 from; out float solid, shine, warm; flat out float front, sparkle, kind;
  vec4 look(sampler2D t, int i) { return texelFetch(t, ivec2(i % 1024, i / 1024), 0); }
  void main() {
    int i = int(corner.w) * 2;
    vec4 place = look(still, i), about = look(still, i + 1), a = look(live, i), b = look(live, i + 1);
    vec2 stalk = place.zw, k = corner.xy - stalk, down = vec2(cos(about.z), sin(about.z)), across = vec2(-down.y, down.x);
    float u = dot(k, down), w = dot(k, across), r = about.w, bowl = .3 * w * w / r;

    // Turn the leaf in depth about its stalk: nod towards the camera, twist, then swing
    float nod = a.w, twist = b.x;
    float along = u * (cos(nod) - .5 * sin(nod)) - bowl * sin(nod), wide = w * cos(twist) - (bowl + .3 * u) * sin(twist);
    vec2 q = down * along + across * wide;
    q = vec2(q.x * cos(a.z) - q.y * sin(a.z), q.x * sin(a.z) + q.y * cos(a.z));
    vec2 p = place.xy + stalk + q + a.xy;

    from = place.xy + corner.xy; solid = corner.z; kind = about.x; front = about.y;
    shine = nod * (.55 + .35 * (u / r - 1.)) + twist * (b.z + .9 * w / r);
    warm = b.w; sparkle = b.y;
    vec2 s = (p - origin) / scale / view;
    gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., 0, 1);
  }`;

  const leafFragment = `${shared}
  ${here}
  ${daylight}
  in vec2 from; in float solid, shine, warm; flat in float front, sparkle, kind; out vec4 color;
  void main() {
    float a = texture(edges, from / size).r * smoothstep(0., 1., solid);
    if (front < .5) a *= 1. - texture(edges, here() / size).b;
    if (a < .004) discard;
    vec3 c = texture(leaves, from / size).rgb;
    float lit = (shine * .8 + sparkle) * mix(1., .45, smoothstep(.35, .7, c.g)) + warm;
    lit = lit / (1. + abs(lit) * (lit > 0. ? 1.6 : 2.4));       // never blown out, never black
    c *= 1. + lit * vec3(1.08, 1., .8);
    c += vec3(.75, .9, .7) * .045 * smoothstep(.25, .6, shine) * smoothstep(.12, .4, c.g);   // a glint when it faces the sun
    color = vec4(dimmed(c, here()) * (kind > 1.5 ? mix(1., daylight(here()), .6) : 1.), a);
  }`;

  const bladeVertex = `${shared}
  ${chance}
  in vec4 place, form; in vec2 sort;                            // where it is and its root; how far along, side, half width, which blade; kind and plant
  out vec2 from; out float side, wide, shine, along; flat out float kind;
  float ring(float who, float rate) {                           // springs back and forth at its own pace, stronger and weaker, never in step
    return sin(6.2832 * (rate * time + hash(ivec2(int(who), 7))) + 5. * noise(vec2(time * .45, who))) * (.25 + 1.5 * noise(vec2(time * .65 + 50., who)));
  }
  void main() {
    kind = sort.x; along = form.x; side = form.y; wide = form.z; from = place.xy;
    vec4 give = kind < .5 ? vec4(.012, .030, .015, 1.3) : kind < 1.5 ? vec4(.08, .115, .09, .8) : kind < 2.5 ? vec4(.065, .125, .085, 1.1) : vec4(.14, .21, .06, 1.25);   // lean, sway, whip of the tip, swings a second
    vec2 root = place.zw, uv = root / size, d = place.xy - root;
    vec4 wind = texture(air, uv);
    float who = form.w, push = strength * wind.z * (.35 + 1.3 * texture(air, uv * vec2(3.1, 2.3) + .31).w), pace = give.w * (.75 + .6 * hash(ivec2(int(who), 3)));
    float own = ring(who, pace), clump = ring(9000. + sort.y * 11. + floor(who * .25) * (kind > 2.5 ? 1. : 0.), give.w * .8);
    float bend = push * ((give.x + give.y * (.55 * clump + .85 * own)) * along + give.z * ring(who + 20000., pace * 2.3) * along * along * along);
    float c = cos(bend), n = sin(bend), reach = 1. + push * .06 * along * ring(who + 40000., pace * .7);   // towards and away from the camera
    shine = push * along * (.7 * own + .5 * clump);
    vec2 p = root + vec2(c * d.x - n * d.y, n * d.x + c * d.y) * reach, s = (p - origin) / scale / view;
    gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., 0, 1);
  }`;

  const bladeFragment = `${shared}
  ${here}
  ${daylight}
  in vec2 from; in float side, wide, shine, along; flat in float kind; out vec4 color;
  void main() {
    float a = clamp((1. - abs(side)) * wide + .2, 0., 1.);
    if (kind < 2.5) a *= texture(edges, from / size).r; else a *= .9 * smoothstep(0., .25, along);
    if (a < .004) discard;
    vec3 c = kind < 2.5 ? texture(leaves, from / size).rgb : texture(house, from / size).rgb;
    c *= 1. + clamp(shine, -.8, 1.2) * (kind < .5 ? .14 : .26) * vec3(1.06, 1., .8);
    color = vec4(dimmed(c, here()) * mix(1., daylight(here()), .8), a);
  }`;

  const load = (name) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = canvas.dataset.breeze + name;
    });

  const start = async () => {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return;

    const build = (...sources) => {
      const program = gl.createProgram();
      sources.forEach((source, i) => {
        const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      });
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "breeze");
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i += 1) {
        const name = gl.getActiveUniform(program, i).name.replace("[0]", "");
        at[name] = gl.getUniformLocation(program, name);
      }
      return { program, at };
    };
    const scene = build(sceneVertex, sceneFragment), foliage = build(leafVertex, leafFragment), grass = build(bladeVertex, bladeFragment);

    const names = ["house.webp", "within.webp", "leaves.webp", "edges.webp", "light.webp", "sway.png", "sun.png"];
    const list = (name) => fetch(canvas.dataset.breeze + name).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r)));
    const [leafList, bladeList, ...images] = await Promise.all([list("leaves.bin"), list("blades.bin"), ...names.map(load)]);
    leaves = readLeaves(leafList);
    const blades = readBlades(bladeList);

    const texture = (unit, filter, wrap = gl.CLAMP_TO_EDGE) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    };
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    images.forEach((image, i) => {
      texture(i, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    });
    const AIR = 7, STILL = 8, LIVE = 9, WIDE = 1024, TALL = Math.ceil((leaves.count * 2) / WIDE);
    texture(AIR, gl.LINEAR, gl.MIRRORED_REPEAT);
    const still = new Float32Array(WIDE * TALL * 4), live = new Float32Array(WIDE * TALL * 4);
    const corners = [], faces = [];
    for (let i = 0; i < leaves.count; i += 1) {
      const l = leaves, rings = l.kind[i] === 1 ? [1] : [0.55, 1], first = corners.length / 4, n = l.rays;
      still.set([l.x[i], l.y[i], l.ax[i], l.ay[i], l.kind[i], l.front[i], l.hang[i], l.r[i]], i * 8);
      corners.push(0, 0, 1, i);
      rings.concat(2).forEach((ring) => {                       // the last ring fades out just past the edge
        l.rim[i].forEach((r, k) => {
          const reach = ring === 2 ? r + 2.8 : r * ring + (ring === 1 ? 1.2 : 0), a = (k / n) * 2 * Math.PI;
          corners.push(Math.cos(a) * reach, Math.sin(a) * reach, ring === 2 ? 0 : 1, i);
        });
      });
      for (let k = 0; k < n; k += 1) {
        const next = (k + 1) % n;
        faces.push(first, first + 1 + k, first + 1 + next);
        for (let ring = 0; ring < rings.length; ring += 1) {
          const a = first + 1 + ring * n + k, b = first + 1 + ring * n + next;
          faces.push(a, a + n, b, b, a + n, b + n);
        }
      }
    }
    texture(STILL, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDE, TALL, 0, gl.RGBA, gl.FLOAT, still);
    texture(LIVE, gl.NEAREST);

    const mesh = gl.createVertexArray(), ribbons = gl.createVertexArray(), bare = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    const slot = gl.getAttribLocation(foliage.program, "corner");
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(faces), gl.STATIC_DRAW);

    gl.bindVertexArray(ribbons);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, blades.points, gl.STATIC_DRAW);
    [["place", 4, 0], ["form", 4, 16], ["sort", 2, 32]].forEach(([name, many, skip]) => {
      const at = gl.getAttribLocation(grass.program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, many, gl.FLOAT, false, 40, skip);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, blades.faces, gl.STATIC_DRAW);

    const units = { house: 0, within: 1, leaves: 2, edges: 3, light: 4, sway: 5, sun: 6, air: AIR, still: STILL, live: LIVE };
    [scene, foliage, grass].forEach(({ program, at }) => {
      gl.useProgram(program);
      Object.keys(units).forEach((name) => at[name] && gl.uniform1i(at[name], units[name]));
    });
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Draw only the part of the photo that object-fit: cover would show, at the photo's own sharpness
    let detail = 1;
    const fit = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const zoom = Math.min(PHOTO_W / w, PHOTO_H / h);          // photo pixels per page pixel
      const cw = w * zoom, ch = h * zoom;
      const k = Math.min(1, Math.sqrt(MAX_PIXELS / (cw * ch))) * detail;
      canvas.width = Math.round(cw * k);
      canvas.height = Math.round(ch * k);
      gl.viewport(0, 0, canvas.width, canvas.height);
      [scene, foliage, grass].forEach(({ program, at }) => {
        gl.useProgram(program);
        gl.uniform2f(at.origin, (PHOTO_W - cw) / 2, (PHOTO_H - ch) / 2);
        gl.uniform2f(at.view, canvas.width, canvas.height);
        gl.uniform1f(at.scale, ch / canvas.height);
      });
    };

    let clock = 0, steps = 0, last = 0, frame = 0, visible = false, slow = 0, stopped = false;
    const airBefore = new Float32Array(air.length), airNow = new Float32Array(air.length);

    const stop = () => {                                        // back to the plain photo
      stopped = true;
      cancelAnimationFrame(frame);
      canvas.classList.remove("is-playing");
    };

    // Work out where everything is at this moment, between the last two steps of the wind
    const settle = () => {
      while (steps * STEP <= clock) {
        const time = begin + steps * STEP;
        airBefore.set(air);
        blow(time);
        swayBranches(time);
        swingLeaves(time);
        steps += 1;
      }
      const f = 1 - (steps * STEP - clock) / STEP, l = leaves, soft = Math.min(1, clock / 2);
      for (let i = 0; i < air.length; i += 1) airNow[i] = airBefore[i] + (air[i] - airBefore[i]) * f;
      const swap = air.slice();
      air.set(airNow);
      for (let i = 0; i < l.count; i += 1) {
        const j = i * MOVES, o = i * 8, x = l.x[i] + l.ax[i], y = l.y[i] + l.ay[i], far = l.far[i] * STRENGTH;
        const at = (m) => (l.before[j + m] + (l.at[j + m] - l.before[j + m]) * f) * STRENGTH;
        const twig = at(0), gust = branchAt(x, y, 2), kind = l.kind[i];
        live[o] = far * branchAt(x, y, 0) + twig * l.tx[i];
        live[o + 1] = far * branchAt(x, y, 1) + twig * l.ty[i];
        live[o + 2] = at(1);
        live[o + 3] = at(2);
        live[o + 4] = at(3);
        live[o + 5] = kind === 1 ? 0.5 * gust * STRENGTH * (wander(l.whole[i] * 17.3 + clock * 2.4) - 0.5) : 0;
        live[o + 6] = 0.9 * (hash(l.whole[i] + 30000) - 0.4);
        live[o + 7] = 0.34 * soft * gust * STRENGTH * (branchAt(x, y, 3) - 0.5);
      }
      l.falls.forEach((fall, n) => {                             // a leaf comes down across the view, tumbling as it goes
        const i = l.count - LOOSE + n, o = i * 8;
        if (fall.at < 0 && clock > fall.next && gustAt(0.8) > 0.6) Object.assign(fall, { at: clock, x: 260 + 1100 * Math.random(), turn: 6 * Math.random() });
        const t = clock - fall.at, y = -40 + 215 * t + 16 * Math.sin(3.7 * t + fall.turn), away = fall.at < 0 || y > PHOTO_H + 60;
        if (away && fall.at >= 0) Object.assign(fall, { at: -1, next: clock + 9 + 16 * Math.random() });
        live[o] = away ? -1e5 : fall.x + 62 * t + 34 * Math.sin(1.9 * t + fall.turn) - l.x[i];
        live[o + 1] = y - l.y[i];
        live[o + 2] = 0.9 * Math.sin(1.9 * t + fall.turn + 0.8);
        live[o + 3] = 1.1 * Math.sin(3.1 * t + fall.turn);
        live[o + 4] = 2.6 * t + fall.turn;
        live[o + 5] = live[o + 7] = 0;
      });
      gl.activeTexture(gl.TEXTURE0 + AIR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, COLS, ROWS, 0, gl.RGBA, gl.FLOAT, airNow);
      gl.activeTexture(gl.TEXTURE0 + LIVE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDE, TALL, 0, gl.RGBA, gl.FLOAT, live);
      air.set(swap);
    };

    const draw = (now) => {
      const gap = last ? now - last : 16;
      last = now;
      clock += Math.min(gap, 50) / 1000;
      settle();

      gl.disable(gl.BLEND);
      const time = begin + clock;
      [scene, foliage, grass].forEach(({ program, at }) => {
        gl.useProgram(program);
        gl.uniform1f(at.strength, STRENGTH);
        gl.uniform1f(at.time, time);
        gl.uniform1f(at.wake, ease(Math.min(1, clock / 3)));
        gl.uniform2f(at.veil, cloud(time), cloud(time - 2.2));   // the cloud's shadow comes in from the left
      });
      gl.useProgram(scene.program);
      gl.bindVertexArray(bare);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.useProgram(foliage.program);
      gl.bindVertexArray(mesh);
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_INT, 0);
      gl.useProgram(grass.program);
      gl.bindVertexArray(ribbons);
      gl.drawElements(gl.TRIANGLES, blades.faces.length, gl.UNSIGNED_INT, 0);
      canvas.classList.add("is-playing");

      // On a slow computer, draw with less detail; if that isn't enough, leave the photo
      slow = gap < 250 ? slow * 0.97 + gap * 0.03 : slow;
      if (clock > 4 && slow > 30) {
        if (detail < 0.6) return stop();
        detail *= 0.75;
        slow = 16;
        fit();
      }
      frame = requestAnimationFrame(draw);
    };

    const update = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !document.hidden && !stopped) frame = requestAnimationFrame(draw);
    };

    canvas.addEventListener("webglcontextlost", stop);
    document.addEventListener("visibilitychange", update);
    new ResizeObserver(fit).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(canvas);
    fit();
  };

  const go = () => start().catch((problem) => console.warn("Breeze:", problem));
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go);
})();
