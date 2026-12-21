/* VELA HQ — 3D office scene (three.js, local build, no CDN)
   Isometric room: one desk per person, floating name+status pills, bright warm
   black-and-gold lighting, grid floor, city skyline on the back wall. */
import * as THREE from '../three.module.min.js';

const AR = 'ar';
const FONT = '"SF Arabic","Geeza Pro","Segoe UI",Tahoma,system-ui,sans-serif';

/* ---------- canvas text helpers ---------- */
function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  return { c, ctx };
}

function drawStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  const long = r, short = r * 0.30;
  ctx.moveTo(0, -long);
  ctx.quadraticCurveTo(short * 0.7, -short, long, 0);
  ctx.quadraticCurveTo(short * 0.7, short, 0, long);
  ctx.quadraticCurveTo(-short * 0.7, short, -long, 0);
  ctx.quadraticCurveTo(-short * 0.7, -short, 0, -long);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(1, r * 0.035);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.32, r * 0.42, -0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function textureFromCanvas(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}


/* soft round glow sprite texture, reused by lamps and the hologram */
function radialGlowCanvas() {
  const { c, ctx } = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,240,205,0.45)');
  g.addColorStop(1, 'rgba(255,235,190,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function textSprite(lines, opts = {}) {
  const {
    w = 512, h = 256, bg = 'rgba(10,9,6,0.86)', border = 'rgba(201,162,39,0.6)',
    align = 'center', pad = 22, color = '#f6f1e6', rtl = true, radius = 26
  } = opts;
  const { c, ctx } = canvas2d(w, h);
  ctx.clearRect(0, 0, w, h);
  if (bg) {
    ctx.fillStyle = bg;
    roundRect(ctx, 3, 3, w - 6, h - 6, radius);
    ctx.fill();
    ctx.strokeStyle = border; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const x = align === 'center' ? w / 2 : (rtl ? w - pad : pad);
  let y = pad + 6;
  for (const ln of lines) {
    ctx.fillStyle = ln.color || color;
    ctx.font = `${ln.weight || 600} ${ln.size || 44}px ${FONT}`;
    if (ln.star) { drawStar(ctx, align === 'center' ? w / 2 : x, y + 4, ln.size * 0.5, ln.color || '#c9a227'); y += (ln.size || 44) * 1.1; continue; }
    ctx.fillText(ln.text || '', x, y + (ln.size || 44) * 0.55);
    y += (ln.size || 44) * 1.24;
  }
  const tex = textureFromCanvas(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  return new THREE.Sprite(mat);
}

/* ---------- scene ---------- */
export function createOffice(canvas, opts = {}) {
  const onSelect = opts.onSelect || (() => {});
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    throw new Error('webgl-unavailable');
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(canvas.clientWidth || 800, canvas.clientHeight || 600, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.42;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16120c);
  scene.fog = new THREE.Fog(0x16120c, 60, 130);

  /* isometric: orthographic camera, whole room readable in one frame */
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 240);

  const GOLD = 0xc9a227, GOLD_L = 0xf3dda2, WINE = 0x7a1f35, SILVER = 0xc9ced8;

  /* ---------- lights: bright, warm, no dark cave ---------- */
  const hemi = new THREE.HemisphereLight(0xfff2d8, 0x6a5940, 3.4);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0xfff3dd, 1.55);
  scene.add(amb);

  const key = new THREE.DirectionalLight(0xfff6e2, 3.1);
  key.position.set(12, 20, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -22; key.shadow.camera.right = 22;
  key.shadow.camera.top = 22; key.shadow.camera.bottom = -22;
  key.shadow.camera.near = 1; key.shadow.camera.far = 70;
  key.shadow.bias = -0.0006;
  key.shadow.radius = 2.2;
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xffe0b6, 1.3);
  fill.position.set(-14, 12, 10);
  scene.add(fill);

  // one warm wash over the whole floor: the room reads lit, not spotty
  const wash = new THREE.PointLight(0xffd6a2, 95, 70, 1.9);
  wash.position.set(0, 9, 2);
  scene.add(wash);

  /* ---------- materials ---------- */
  const matFloor = new THREE.MeshStandardMaterial({ color: 0x6d5c41, roughness: 0.66, metalness: 0.14 });
  const matWall = new THREE.MeshStandardMaterial({ color: 0x4b3f2e, roughness: 0.88, metalness: 0.06 });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.3, metalness: 0.8, emissive: 0x6a5210, emissiveIntensity: 0.9 });
  const matDeskTop = new THREE.MeshStandardMaterial({ color: 0xa18455, roughness: 0.4, metalness: 0.26 });
  const matDeskLeg = new THREE.MeshStandardMaterial({ color: 0x3b2f20, roughness: 0.5, metalness: 0.5 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x2b261d, roughness: 0.66, metalness: 0.35 });
  const matChair = new THREE.MeshStandardMaterial({ color: 0x413322, roughness: 0.72, metalness: 0.2 });
  const matGlow = (col, inten = 1.6) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: inten, roughness: 0.4 });

  const office = new THREE.Group();
  scene.add(office);
  let floorGrid = null, logoGlow = null, cityTex = null;

  // a phone screen is tall: build a narrower, deeper room so it can fill the frame
  const TALL_ROOM = (canvas.clientWidth || window.innerWidth || 1) / (canvas.clientHeight || window.innerHeight || 1) < 1;
  const ROOM_W = TALL_ROOM ? 12.6 : 18, ROOM_D = TALL_ROOM ? 15 : 18, WALL_H = 11;

  /* ---------- floor: warm grid, lit ---------- */
  {
    const { c, ctx } = canvas2d(1024, 768);
    ctx.fillStyle = '#6d5c41'; ctx.fillRect(0, 0, 1024, 768);
    const grd = ctx.createRadialGradient(512, 384, 40, 512, 384, 560);
    grd.addColorStop(0, 'rgba(255,226,175,0.30)');
    grd.addColorStop(1, 'rgba(0,0,0,0.06)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 1024, 768);
    ctx.strokeStyle = 'rgba(255,235,190,0.42)'; ctx.lineWidth = 2;
    for (let i = 1; i < 16; i++) { ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, 768); ctx.stroke(); }
    for (let i = 1; i < 12; i++) { ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(1024, i * 64); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(201,162,39,0.30)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(512, 384, 372, 268, 0, 0, Math.PI * 2); ctx.stroke();
    drawStar(ctx, 512, 384, 120, 'rgba(201,162,39,0.24)');
    const tex = textureFromCanvas(c);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    office.add(floor);
    floorGrid = floor;
  }

  /* ---------- back wall: city skyline ---------- */
  {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, WALL_H, 0.6), matWall);
    wall.position.set(0, WALL_H / 2, -ROOM_D / 2);
    wall.receiveShadow = true;
    office.add(wall);

    const { c, ctx } = canvas2d(2048, 900);
    const sky = ctx.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, '#43351f'); sky.addColorStop(0.55, '#54432a'); sky.addColorStop(1, '#2c2317');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 2048, 900);
    // moon-ish glow
    const glow = ctx.createRadialGradient(1560, 190, 20, 1560, 190, 420);
    glow.addColorStop(0, 'rgba(255,230,175,0.45)'); glow.addColorStop(1, 'rgba(255,222,160,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 2048, 900);
    // towers
    let x = 0, seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    while (x < 2048) {
      const w = 70 + rnd() * 120;
      const h = 300 + rnd() * 520;
      const y = 900 - h;
      ctx.fillStyle = 'rgba(28,23,15,0.94)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(201,162,39,0.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      // lit windows
      for (let wy = y + 16; wy < 880; wy += 22) {
        for (let wx = x + 12; wx < x + w - 12; wx += 20) {
          if (rnd() > 0.42) {
            const a = 0.28 + rnd() * 0.6;
            ctx.fillStyle = rnd() > 0.75 ? `rgba(255,238,200,${a})` : `rgba(243,206,120,${a * 0.9})`;
            ctx.fillRect(wx, wy, 9, 12);
          }
        }
      }
      x += w + 14 + rnd() * 26;
    }
    // floor haze so the city sits into the room
    const haze = ctx.createLinearGradient(0, 760, 0, 900);
    haze.addColorStop(0, 'rgba(109,92,65,0)'); haze.addColorStop(1, 'rgba(109,92,65,0.95)');
    ctx.fillStyle = haze; ctx.fillRect(0, 760, 2048, 140);
    cityTex = textureFromCanvas(c);
    const city = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W - 0.4, 8.4),
      new THREE.MeshBasicMaterial({ map: cityTex }));
    city.position.set(0, 4.2, -ROOM_D / 2 + 0.33);
    office.add(city);

    // VELA mark above the skyline
    const { c: lc, ctx: lx } = canvas2d(1024, 420);
    drawStar(lx, 512, 120, 86, '#e8d59a');
    lx.fillStyle = '#f7f2e6'; lx.textAlign = 'center';
    lx.font = `600 96px ${FONT}`; lx.letterSpacing = '16px';
    lx.fillText('VELA', 512, 288);
    lx.fillStyle = 'rgba(201,162,39,0.92)';
    lx.font = `500 32px ${FONT}`; lx.fillText('S T U D I O', 512, 344);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.0),
      new THREE.MeshBasicMaterial({ map: textureFromCanvas(lc), transparent: true }));
    logo.position.set(0, WALL_H - 1.7, -ROOM_D / 2 + 0.34);
    office.add(logo);
    const lg = new THREE.Mesh(new THREE.PlaneGeometry(11, 5),
      new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.10, depthWrite: false }));
    lg.position.set(0, WALL_H - 1.7, -ROOM_D / 2 + 0.3);
    office.add(lg);
    logoGlow = lg;

    // side walls, low so the isometric view stays open
    for (const sx of [-ROOM_W / 2, ROOM_W / 2]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.2, ROOM_D), matWall);
      side.position.set(sx, 1.6, 0);
      side.receiveShadow = true;
      office.add(side);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, ROOM_D), matTrim);
      cap.position.set(sx, 3.24, 0);
      office.add(cap);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.14, 0.12), matTrim);
    band.position.set(0, 8.5, -ROOM_D / 2 + 0.34);
    office.add(band);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.09, 0.1), matTrim);
    band2.position.set(0, 0.6, -ROOM_D / 2 + 0.34);
    office.add(band2);
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, 0.7), matTrim);
    backTrim.position.set(0, 0.06, -ROOM_D / 2 + 0.1);
    office.add(backTrim);
  }

  /* ---------- task board on the back wall ---------- */
  const board = { group: new THREE.Group(), mesh: null, tex: null, c: null, ctx: null };
  {
    const { c, ctx } = canvas2d(1024, 600);
    board.c = c; board.ctx = ctx;
    const tex = textureFromCanvas(c);
    board.tex = tex;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.1, 3.7, 0.16), matTrim);
    board.group.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.4), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.z = 0.1;
    face.userData.pick = { type: 'board', id: 'board' };
    board.mesh = face;
    board.group.add(face);
    board.group.position.set(ROOM_W / 2 - 3.35, 4.6, -ROOM_D / 2 + 0.5);
    board.group.rotation.y = -0.12;
    office.add(board.group);
  }

  /* ---------- desks ---------- */
  const peopleLayer = new THREE.Group();
  office.add(peopleLayer);
  const avatars = new Map();
  const deskOf = new Map();

  const LAYOUT = {
    mahmoud: [5.4, -2.2], karim: [0, 3.4], ali: [5.2, 3.4],
    claude: [-5.4, -2.2], chatgpt: [-5.2, 3.4]
  };
  const SPARE = [[-6.4, -6.2], [6.4, -6.2], [-5.2, 7.2], [0, 7.2], [5.2, 7.2]];
  /* a phone screen is tall and narrow: pack the desks into a narrower, deeper grid
     so the room can fill the height without losing a desk */
  const LAYOUT_TALL = {
    mahmoud: [0, -2.6], karim: [2.7, 3.3],
    ali: [-2.7, -0.2], claude: [2.7, -0.2],
    chatgpt: [-2.7, 3.3]
  };
  const SPARE_TALL = [[0, 6.4], [-2.7, 6.4], [2.7, 6.4]];
  const isTall = () => (canvas.clientWidth || 1) / (canvas.clientHeight || 1) < 1;
  const spotFor = (id, index) => {
    const tall = isTall();
    const table = tall ? LAYOUT_TALL : LAYOUT;
    const spare = tall ? SPARE_TALL : SPARE;
    return table[id] || spare[index % spare.length] || [0, 6.6];
  };

  function buildDesk(p) {
    const g = new THREE.Group();
    const accent = new THREE.Color(p.color || '#c9a227');

    const top = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 1.55), matDeskTop);
    top.position.y = 0.76; top.castShadow = true; top.receiveShadow = true;
    g.add(top);
    for (const [lx, lz] of [[-1.4, -0.62], [1.4, -0.62], [-1.4, 0.62], [1.4, 0.62]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.1), matDeskLeg);
      leg.position.set(lx, 0.38, lz); leg.castShadow = true;
      g.add(leg);
    }
    // monitor
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.24, 10), matDark);
    stand.position.set(0, 0.94, -0.44); g.add(stand);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.7, 0.05), matDark);
    screen.position.set(0, 1.32, -0.46); screen.castShadow = true;
    g.add(screen);
    const { c: sc, ctx: sx } = canvas2d(256, 144);
    const bgGrad = sx.createLinearGradient(0, 0, 0, 144);
    bgGrad.addColorStop(0, '#f3ecda'); bgGrad.addColorStop(1, '#cfc3a4');
    sx.fillStyle = bgGrad; sx.fillRect(0, 0, 256, 144);
    sx.fillStyle = 'rgba(201,162,39,0.95)';
    sx.fillRect(0, 0, 256, 22);
    sx.fillStyle = 'rgba(24,18,8,0.9)';
    sx.fillRect(10, 7, 74, 8);
    sx.fillStyle = 'rgba(122,31,53,0.85)';
    sx.fillRect(14, 34, 96, 10); sx.fillRect(14, 52, 160, 6); sx.fillRect(14, 66, 130, 6);
    sx.fillStyle = 'rgba(40,32,16,0.8)';
    sx.fillRect(14, 84, 228, 6); sx.fillRect(14, 98, 200, 6); sx.fillRect(14, 112, 216, 6);
    sx.fillStyle = `rgba(${Math.round(accent.r * 255)},${Math.round(accent.g * 255)},${Math.round(accent.b * 255)},0.9)`;
    sx.fillRect(14, 118, 64, 12);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.62),
      new THREE.MeshBasicMaterial({ map: textureFromCanvas(sc) }));
    face.position.set(0, 1.32, -0.43);
    g.add(face);
    // keyboard + mouse
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.3), matDark);
    kb.position.set(0, 0.84, -0.02); kb.castShadow = true; g.add(kb);
    const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), matDark);
    mouse.scale.set(1, 0.6, 1.3); mouse.position.set(0.66, 0.84, 0.02); g.add(mouse);
    // lamp
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 12), matDark);
    lampBase.position.set(-1.18, 0.83, -0.34); g.add(lampBase);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.9, 8), matDark);
    arm.position.set(-1.18, 1.28, -0.34); g.add(arm);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.26, 16, 1, true), matGlow(0xffd9a0, 1.1));
    shade.position.set(-1.05, 1.66, -0.16); shade.rotation.z = -0.35; g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), matGlow(0xffe6bd, 3.2));
    bulb.position.set(-1.0, 1.58, -0.1); g.add(bulb);
    const lampLight = new THREE.PointLight(0xffd6a4, 13, 11, 1.9);
    lampLight.position.set(-1.0, 1.5, -0.1);
    g.add(lampLight);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textureFromCanvas(radialGlowCanvas()), color: 0xffdda8,
      transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    glow.scale.set(1.5, 1.5, 1);
    glow.position.set(-1.0, 1.56, -0.1);
    g.add(glow);
    // cup + plant
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 12), matDark);
    cup.position.set(1.06, 0.9, 0.4); cup.castShadow = true; g.add(cup);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.8 }));
    pot.position.set(1.32, 0.94, -0.52); pot.castShadow = true; g.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4e7a45, roughness: 0.85, emissive: 0x1c2f18, emissiveIntensity: 0.5 });
    for (const [ox, oy, oz, r] of [[0, 0.18, 0, 0.15], [-0.11, 0.1, 0.06, 0.1], [0.12, 0.12, -0.04, 0.11]]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), leafMat);
      leaf.position.set(1.32 + ox, 1.06 + oy, -0.52 + oz); leaf.castShadow = true;
      g.add(leaf);
    }
    // chair
    const chair = new THREE.Group();
    chair.position.set(0, 0, -1.32);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.62), matChair);
    seat.position.y = 0.5; seat.castShadow = true; chair.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.09), matChair);
    back.position.set(0, 0.88, -0.28); back.castShadow = true; chair.add(back);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 8), matDark);
    stem.position.y = 0.26; chair.add(stem);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 14), matDark);
    foot.position.y = 0.04; chair.add(foot);
    g.add(chair);
    g.userData = { chair, lampLight, bulb, face, accent, glow };
    return g;
  }

  /* ---------- seated people ---------- */
  function buildPerson(p, index) {
    const g = new THREE.Group();
    const color = new THREE.Color(p.color || '#c9a227');
    const ai = !!p.ai;

    const skin = new THREE.MeshStandardMaterial({ color: 0xe6c6a4, roughness: 0.72, metalness: 0.02 });
    const skinM = ai
      ? new THREE.MeshStandardMaterial({ color: 0xdcefff, roughness: 0.3, metalness: 0.25, transparent: true, opacity: 0.72, emissive: 0x8fb6d6, emissiveIntensity: 1.0 })
      : skin;
    const cloth = new THREE.MeshStandardMaterial({
      color, roughness: 0.6, metalness: 0.1,
      transparent: ai, opacity: ai ? 0.62 : 1,
      emissive: ai ? color : 0x000000, emissiveIntensity: ai ? 0.9 : 0
    });
    const dark = new THREE.MeshStandardMaterial({
      color: 0x241f18, roughness: 0.82, metalness: 0.14,
      transparent: ai, opacity: ai ? 0.55 : 1,
      emissive: ai ? color : 0x000000, emissiveIntensity: ai ? 0.25 : 0
    });

    const body = new THREE.Group();
    body.position.y = ai ? 0.12 : 0;
    g.add(body);

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.3), dark);
    hips.position.set(0, 0.62, 0.02); hips.castShadow = !ai;
    body.add(hips);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.205, 0.58, 12), cloth);
    torso.position.set(0, 0.94, 0.02); torso.castShadow = !ai;
    body.add(torso);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.1, 8), skinM);
    neck.position.set(0, 1.26, 0.02); body.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), skinM);
    head.position.set(0, 1.42, 0.02); head.castShadow = !ai;
    body.add(head);
    const hairMat = ai
      ? new THREE.MeshStandardMaterial({ color: 0xb9ddf2, roughness: 0.3, metalness: 0.4, transparent: true, opacity: 0.5, emissive: 0x8fb6d6, emissiveIntensity: 0.9 })
      : new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.9 });
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.207, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hair.position.set(0, 1.44, 0.02);
    body.add(hair);

    const arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.36, 4, 8), cloth);
      arm.position.set(sx * 0.27, 0.94, -0.2);
      arm.rotation.x = -1.15;
      arm.castShadow = !ai;
      arms.push(arm);
      body.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), skinM);
      hand.position.set(sx * 0.27, 0.86, -0.42);
      body.add(hand);
    }

    for (const sx of [-0.13, 0.13]) {
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 4, 8), dark);
      thigh.position.set(sx, 0.55, -0.16); thigh.rotation.x = Math.PI / 2.1;
      body.add(thigh);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 4, 8), dark);
      shin.position.set(sx, 0.26, -0.34); shin.rotation.x = 0.2;
      body.add(shin);
    }

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012;
    g.add(shadow);

    const aiRings = [];
    if (ai) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 26),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18 }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02;
      g.add(disc);
      for (const [ry, rr] of [[0.5, 0.62], [1.15, 0.5], [1.62, 0.4]]) {
        const tor = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.011, 6, 36),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }));
        tor.rotation.x = Math.PI / 2; tor.position.y = ry;
        g.add(tor); aiRings.push(tor);
      }
    }

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.2, 10),
      new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.1;
    hit.userData.pick = { type: 'person', id: p.id };
    g.add(hit);
    for (const m of [torso, head, hair, hips]) m.userData.pick = { type: 'person', id: p.id };

    g.userData = { id: p.id, phase: index * 1.7, head, hair, body, torso, arms, ai, aiRings,
      talkUntil: 0, talkStart: 0, label: null };
    return g;
  }

  /* Instinct gets a hologram platform instead of a desk */
  function buildHologram(p) {
    const g = new THREE.Group();
    const color = new THREE.Color(p.color || '#7fa8c9');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.16, 40),
      new THREE.MeshStandardMaterial({ color: 0x4a3f28, roughness: 0.45, metalness: 0.55, emissive: 0x2a2210, emissiveIntensity: 0.7 }));
    base.position.y = 0.08; base.receiveShadow = true;
    g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.035, 8, 60),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.18;
    g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14 }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.17;
    g.add(disc);
    const fig = buildPerson(p, 3);
    fig.position.y = 0.42;
    fig.scale.setScalar(1.15);
    g.add(fig);
    const beams = [];
    for (let i = 0; i < 3; i++) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.75 - i * 0.13, 0.014, 6, 44),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 }));
      tor.rotation.x = Math.PI / 2; tor.position.y = 0.9 + i * 0.45;
      g.add(tor); beams.push(tor);
    }
    g.userData = { fig, ring, disc, beams, color };
    return g;
  }

  /* ---------- layout ---------- */
  const deptPlaques = new THREE.Group();
  office.add(deptPlaques);
  let plaqueKey = '';

  function placePerson(p, index) {
    let a = avatars.get(p.id);
    const isHolo = p.id === 'instinct';
    if (a && a.kind !== (isHolo ? 'holo' : 'desk')) { peopleLayer.remove(a.g); avatars.delete(p.id); a = null; }
    if (!a) {
      if (isHolo) {
        const holo = buildHologram(p);
        holo.position.set(0, 0, isTall() ? -6.8 : -6.6);
        peopleLayer.add(holo);
        avatars.set(p.id, { kind: 'holo', g: holo, fig: holo.userData.fig });
      } else {
        const desk = buildDesk(p);
        const pos = spotFor(p.id, index);
        desk.position.set(pos[0], 0, pos[1]);
        const fig = buildPerson(p, index);
        fig.position.set(pos[0], 0, pos[1] - 1.0);
        peopleLayer.add(desk);
        peopleLayer.add(fig);
        avatars.set(p.id, { kind: 'desk', g: fig, desk, home: new THREE.Vector3(pos[0], 0, pos[1] - 1.0) });
      }
      a = avatars.get(p.id);
    }
    a.data = p;
    const fig = a.fig || a.g;
    // label pill: name + status
    if (a.label) { peopleLayer.remove(a.label); a.label.material.map.dispose(); a.label.material.dispose(); a.label = null; }
    const narrow = ((canvas.clientWidth || 1) / (canvas.clientHeight || 1)) < 0.85;
    const pill = textSprite([
      { text: p.name, size: 40, weight: 700 },
      { text: p.status || '', size: 25, weight: 600, color: p.busy ? '#f3dda2' : 'rgba(160,235,190,0.95)' }
    ], { w: 512, h: 190, pad: 20, bg: 'rgba(12,10,6,0.88)', border: p.busy ? 'rgba(201,162,39,0.7)' : 'rgba(63,191,143,0.45)' });
    const sc = narrow ? 0.9 : 0.86;
    pill.scale.set(2.62 * sc, 0.98 * sc, 1);
    // the seat in front of the hologram needs its pill higher so it does not cover Instinct
    const lift = (narrow && p.id === 'mahmoud') ? 0.72 : 0;
    const base = a.kind === 'holo' ? 4.9 : (narrow && index % 2 ? 3.66 : 3.0 + lift);
    const anchor = a.g.position;
    pill.position.set(anchor.x, base, anchor.z);
    pill.userData.pick = { type: 'person', id: p.id };
    peopleLayer.add(pill);
    a.label = pill;
    fig.userData.label = pill;
  }

  function paintBoard(counts, lang = AR) {
    const ctx = board.ctx, c = board.c;
    const L = lang === 'en'
      ? { title: 'TASK BOARD', cols: ['LATE', 'TODAY', 'TASKS WAITING ON YOU', 'OPEN'] }
      : { title: 'لوحة المهام', cols: ['متأخر', 'النهاردة', 'مهام مستنية قرارك', 'مفتوح'] };
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#241c0d'); g.addColorStop(1, '#150f07');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f6f1e6';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 42px ${FONT}`;
    ctx.fillText(L.title, W / 2, 46);
    drawStar(ctx, 70, 46, 20, '#c9a227');
    drawStar(ctx, W - 70, 46, 20, '#c9a227');
    const cols = [
      { key: 'late', color: '#e0606f' },
      { key: 'today', color: '#c9a227' },
      { key: 'waitYou', color: '#6aa6e0' },
      { key: 'open', color: '#f6f1e6' }
    ];
    const pad = 30, gap = 14;
    const cw = (W - pad * 2 - gap * 3) / 4;
    const top = 92, ch = H - top - 30;
    cols.forEach((col, i) => {
      const x = pad + (3 - i) * (cw + gap);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      roundRect(ctx, x, top, cw, ch, 16); ctx.fill();
      ctx.strokeStyle = 'rgba(201,162,39,0.28)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col.color;
      ctx.font = `600 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(L.cols[i], x + cw / 2, top + 28);
      ctx.fillStyle = '#f6f1e6';
      ctx.font = `700 84px ${FONT}`;
      ctx.fillText(String(counts[col.key] ?? 0), x + cw / 2, top + 108);
      const lines = Math.min(3, counts[col.key] || 0);
      for (let k = 0; k < lines; k++) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        roundRect(ctx, x + 12, top + 158 + k * 32, cw - 24, 20, 8); ctx.fill();
      }
    });
    board.tex.needsUpdate = true;
  }

  function paintPlaques(depts, lang) {
    const key = depts.map(d => d.id + d.name + d.metrics).join('|');
    if (key === plaqueKey) return;
    plaqueKey = key;
    while (deptPlaques.children.length) {
      const ch = deptPlaques.children.pop();
      if (ch.material && ch.material.map) ch.material.map.dispose();
      if (ch.material) ch.material.dispose();
      if (ch.geometry) ch.geometry.dispose();
    }
    const n = depts.length;
    const span = Math.min(ROOM_W - (isTall() ? 6.6 : 4.4), Math.max(0, n - 1) * 4.6);
    depts.forEach((d, i) => {
      const x = -span / 2 + span * (n === 1 ? 0.5 : i / (n - 1));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x40361f, roughness: 0.55, metalness: 0.45, emissive: 0x241d0e, emissiveIntensity: 0.8 }));
      plate.position.set(x, 0.06, 7.9);
      plate.receiveShadow = true;
      plate.userData.pick = { type: 'dept', id: d.id };
      deptPlaques.add(plate);
      const label = textSprite([
        { text: d.name, size: 42, weight: 700 },
        { text: d.metrics || '', size: 24, weight: 500, color: 'rgba(243,221,162,0.95)' }
      ], { w: 512, h: 190, pad: 18, bg: 'rgba(22,18,10,0.92)', border: 'rgba(201,162,39,0.72)' });
      label.scale.set(2.3, 0.86, 1);
      label.position.set(x, 1.35, 7.9);
      label.userData.pick = { type: 'dept', id: d.id };
      deptPlaques.add(label);
    });
  }

  /* ---------- camera: isometric, orthographic ---------- */
  const view = { az: -0.74, pol: 0.93, zoom: 1, target: new THREE.Vector3(0, 4.2, 0) };
  const want = { az: -0.74, pol: 0.93, zoom: 1, target: new THREE.Vector3(0, 4.2, 0) };
  let viewH = 19;

  /* the frame the room has to fit inside: floor corners, wall tops, side-wall tops */
  function roomPoints(topY = WALL_H) {
    const hw = ROOM_W / 2, hd = ROOM_D / 2, V = THREE.Vector3;
    return [
      new V(-hw, 0, -hd), new V(hw, 0, -hd), new V(-hw, 0, hd), new V(hw, 0, hd),
      new V(-hw, topY, -hd), new V(hw, topY, -hd),
      new V(-hw, 3.2, -hd), new V(hw, 3.2, -hd),
      new V(-hw, 3.2, hd), new V(hw, 3.2, hd)
    ];
  }

  /* on a phone the walls may crop, but every desk, person and pill has to stay in frame */
  function contentPoints() {
    const V = THREE.Vector3;
    const pts = [];
    const table = isTall() ? LAYOUT_TALL : LAYOUT;
    for (const id in table) {
      const [x, z] = table[id];
      pts.push(new V(x - 1.8, 0, z - 1.9), new V(x + 1.8, 0, z + 0.9),
        new V(x - 1.8, 3.9, z - 1.9), new V(x + 1.8, 3.9, z + 0.9));
    }
    const hz = isTall() ? -6.8 : -6.6;
    pts.push(new V(-1.8, 0, hz), new V(1.8, 0, hz), new V(0, 5.1, hz));
    // the front row of department plaques has to stay above the bottom strip
    const hd = ROOM_D / 2;
    pts.push(new V(-ROOM_W / 2 + 0.6, 0, hd), new V(ROOM_W / 2 - 0.6, 0, hd),
      new V(-ROOM_W / 2 + 0.6, 1.9, hd), new V(ROOM_W / 2 - 0.6, 1.9, hd));
    return pts;
  }

  /* isometric framing: landscape fits the whole room, portrait fits the desks and
     fills the height between the header and the bottom strip */
  function fitView(instant) {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const aspect = w / h;
    const nar = aspect < 1;
    const az = nar ? -0.26 : -0.74, pol = nar ? 1.0 : 0.93;
    const dir = new THREE.Vector3(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));
    const forward = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    // portrait: the desks decide the width (outer walls may crop), the wall top
    // decides the height so the room still reads tall
    const fitPts = nar ? contentPoints() : roomPoints(WALL_H);
    for (const p of fitPts) {
      const px = p.dot(right), py = p.dot(camUp);
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    if (nar) {
      const hw = ROOM_W / 2;
      for (const p of [new THREE.Vector3(-hw, WALL_H, -ROOM_D / 2), new THREE.Vector3(hw, WALL_H, -ROOM_D / 2)]) {
        const py = p.dot(camUp);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
    }
    const boxW = maxX - minX, boxH = maxY - minY;
    // the slice of the canvas the room may use, and where its middle should land
    const topF = nar ? 0.115 : 0, botF = nar ? 0.20 : 0;
    const sideF = nar ? 0.045 : 0;
    const availW = w * (1 - sideF * 2), availH = h * (1 - topF - botF);
    const cyFrac = topF + (1 - topF - botF) / 2;
    const pad = nar ? 1.0 : 0.98;
    const halfH = Math.max((boxH / 2) * (h / availH), (boxW / 2) * (h / availW)) * pad;
    viewH = halfH * 2;
    lastAspect = aspect;
    const center = right.clone().multiplyScalar((minX + maxX) / 2)
      .add(camUp.clone().multiplyScalar((minY + maxY) / 2));
    want.target.copy(center).add(camUp.clone().multiplyScalar((cyFrac - 0.5) * viewH));
    want.az = az; want.pol = pol; want.zoom = 1;
    if (instant) {
      view.az = want.az; view.pol = want.pol; view.zoom = want.zoom; view.target.copy(want.target);
    }
  }

  function applyFrustum() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const aspect = w / h;
    const halfH = (viewH / 2) / view.zoom;
    const halfW = halfH * aspect;
    camera.left = -halfW; camera.right = halfW;
    camera.top = halfH; camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }

  function applyCamera() {
    const d = 80;
    camera.position.set(
      view.target.x + d * Math.sin(view.pol) * Math.sin(view.az),
      view.target.y + d * Math.cos(view.pol),
      view.target.z + d * Math.sin(view.pol) * Math.cos(view.az)
    );
    camera.lookAt(view.target);
    applyFrustum();
  }

  function focusOn(kind, id) {
    if (kind === 'person') {
      const a = avatars.get(id);
      if (!a) return;
      const f = a.fig || a.g;
      want.target.set(f.position.x, a.kind === 'holo' ? 2.4 : 1.7, f.position.z);
      want.zoom = 2.1; want.pol = 0.95; want.az = -0.62;
    } else if (kind === 'dept') {
      want.target.set(0, 1.0, 7.4); want.zoom = 1.5;
    } else if (kind === 'board') {
      want.target.set(5.4, 4.6, -8.4); want.zoom = 1.7; want.az = -0.5;
    }
  }

  /* ---------- interaction ---------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pickables = [];
  let drag = null, moved = 0;

  function collectPickables() {
    pickables.length = 0;
    scene.traverse(o => { if (o.userData && o.userData.pick && o.visible) pickables.push(o); });
  }

  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    return hits.length ? hits[0].object.userData.pick : null;
  }

  canvas.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, az: view.az, pol: view.pol };
    moved = 0;
    canvas.classList.add('dragging');
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      moved += Math.abs(dx) + Math.abs(dy);
      want.az = Math.max(-1.15, Math.min(0.05, drag.az - dx * 0.0035));
      want.pol = Math.max(0.58, Math.min(1.16, drag.pol - dy * 0.0032));
    } else {
      const hit = pickAt(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
    }
  });
  canvas.addEventListener('pointerup', e => {
    canvas.classList.remove('dragging');
    const wasDrag = moved > 8;
    drag = null;
    if (wasDrag) return;
    const hit = pickAt(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.type === 'person') say(hit.id, 'تمام');
    else if (hit.type === 'dept') flashDept(hit.id);
    onSelect(hit);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('dragging'); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    want.zoom = Math.min(3.2, Math.max(0.65, want.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
  }, { passive: false });

  let pinch = null;
  canvas.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: want.zoom };
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', e => {
    if (pinch && e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      want.zoom = Math.min(3.2, Math.max(0.65, pinch.z * (d / Math.max(1, pinch.d))));
    }
  }, { passive: true });
  canvas.addEventListener('touchend', () => { pinch = null; }, { passive: true });

  /* ---------- resize ---------- */
  let lastAspect = 0;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // a real change of frame shape (rotate, split view) refits the room
    if (!lastAspect || Math.abs(aspect - lastAspect) / lastAspect > 0.06) {
      const z = want.zoom;
      fitView(false);
      want.zoom = z;
      lastAspect = aspect;
    }
    applyFrustum();
  }
  const ro = ('ResizeObserver' in window) ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(canvas);
  window.addEventListener('resize', resize);

  /* ---------- speech bubble ---------- */
  const bubble = document.createElement('div');
  bubble.className = 'say-bubble';
  bubble.hidden = true;
  (canvas.parentElement || document.body).appendChild(bubble);
  let sayUntil = 0, sayFollow = null;
  const sayPos = new THREE.Vector3();
  const tmpV = new THREE.Vector3();

  function say(id, text, ms) {
    const a = avatars.get(id);
    if (!a) return false;
    const fig = a.fig || a.g;
    const t0 = clock.getElapsedTime();
    fig.userData.talkStart = t0;
    fig.userData.talkUntil = t0 + Math.max(0.8, (ms || 2200) / 1000);
    sayFollow = a;
    sayUntil = fig.userData.talkUntil;
    bubble.textContent = text || 'تمام';
    bubble.hidden = false;
    return true;
  }
  function sayAt(v, text, ms) {
    sayFollow = null;
    sayPos.copy(v);
    sayUntil = clock.getElapsedTime() + Math.max(0.8, (ms || 1800) / 1000);
    bubble.textContent = text || 'تمام';
    bubble.hidden = false;
  }
  function flashDept(id) {
    const plates = deptPlaques.children.filter(o => o.userData && o.userData.pick && o.userData.pick.id === id);
    plates.forEach(p => {
      const s = p.scale.clone();
      p.scale.set(s.x * 1.1, s.y * 1.1, s.z);
      setTimeout(() => p.scale.copy(s), 420);
    });
  }
  function updateBubble(t) {
    if (bubble.hidden) return;
    if (t > sayUntil) { bubble.hidden = true; sayFollow = null; return; }
    if (sayFollow) {
      const fig = sayFollow.fig || sayFollow.g;
      tmpV.set(fig.position.x, (sayFollow.kind === 'holo' ? 3.9 : 2.6), fig.position.z);
    } else tmpV.copy(sayPos);
    tmpV.project(camera);
    if (tmpV.z > 1) { bubble.hidden = true; return; }
    const r = canvas.getBoundingClientRect();
    const x = r.left + (tmpV.x * 0.5 + 0.5) * r.width;
    const y = r.top + (-tmpV.y * 0.5 + 0.5) * r.height;
    bubble.style.transform = 'translate(-50%,-100%) translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }

  /* ---------- idle motion ---------- */
  function stepPerson(a, t, lowFx) {
    const fig = a.fig || a.g;
    const u = fig.userData;
    const ph = u.phase || 0;
    if (u.torso) u.torso.scale.y = 1 + Math.sin(t * 1.8 + ph) * 0.02;
    if (u.body) u.body.position.y = (u.ai ? 0.12 : 0) + Math.sin(t * 1.8 + ph) * 0.012;
    if (u.arms && !lowFx) {
      u.arms[0].rotation.x = -1.15 + Math.sin(t * 7.5 + ph) * 0.09;
      u.arms[1].rotation.x = -1.15 + Math.sin(t * 7.1 + ph + 1.3) * 0.09;
    }
    let hy = Math.sin(t * 0.42 + ph) * 0.3;
    let hx = Math.sin(t * 0.31 + ph) * 0.05;
    const talking = t < u.talkUntil;
    if (talking) {
      const w = Math.atan2(camera.position.x - fig.position.x, camera.position.z - fig.position.z) - fig.rotation.y;
      hy = Math.atan2(Math.sin(w), Math.cos(w)) * 0.7;
      hx = Math.max(0, Math.sin((t - u.talkStart) * 11)) * 0.14;
    }
    if (u.head) {
      u.head.rotation.y += (hy - u.head.rotation.y) * 0.1;
      u.head.rotation.x += (hx - u.head.rotation.x) * 0.12;
    }
    if (u.hair && u.head) { u.hair.rotation.y = u.head.rotation.y; u.hair.rotation.x = u.head.rotation.x; }
    if (u.aiRings && !lowFx) u.aiRings.forEach((r, i) => { r.rotation.z = t * (0.6 + i * 0.25); });
    if (a.kind === 'holo') {
      const hu = a.g.userData;
      hu.beams.forEach((b, i) => { b.rotation.z = t * (0.5 + i * 0.3); b.position.y = 0.9 + i * 0.45 + Math.sin(t * 1.2 + i) * 0.04; });
      a.fig.position.y = 0.42 + Math.sin(t * 1.1) * 0.05;
    }
  }

  /* ---------- loop ---------- */
  const clock = new THREE.Clock();
  let running = true, lastT = 0, slowFrames = 0, lowFx = false;

  function tick() {
    if (!running) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(0.06, Math.max(0.001, t - lastT || 0.016));
    lastT = t;

    const k = 0.12;
    view.az += (want.az - view.az) * k;
    view.pol += (want.pol - view.pol) * k;
    view.zoom += (want.zoom - view.zoom) * k;
    view.target.lerp(want.target, k);
    applyCamera();

    if (dt > 0.05) slowFrames++; else slowFrames = Math.max(0, slowFrames - 0.5);
    if (slowFrames > 40) lowFx = true;

    if (!reduced) {
      for (const [, a] of avatars) stepPerson(a, t, lowFx);
      if (logoGlow) logoGlow.material.opacity = 0.09 + Math.sin(t * 0.8) * 0.02;
    }
    updateBubble(t);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  fitView(true);
  applyCamera();
  collectPickables();
  requestAnimationFrame(tick);

  /* ---------- public API ---------- */
  return {
    update(model) {
      const lang = model.lang === 'en' ? 'en' : 'ar';
      (model.people || []).forEach((p, i) => placePerson(p, i));
      for (const [id, a] of avatars) {
        if (!(model.people || []).find(p => p.id === id)) {
          peopleLayer.remove(a.g);
          if (a.desk) peopleLayer.remove(a.desk);
          if (a.label) { peopleLayer.remove(a.label); a.label.material.map.dispose(); a.label.material.dispose(); }
          avatars.delete(id);
        }
      }
      paintBoard(model.board || {}, lang);
      paintPlaques(model.depts || [], lang);
      collectPickables();
    },
    focus: focusOn,
    say: (id, text, ms) => say(id, text, ms),
    sayAt: (x, y, z, text, ms) => sayAt(new THREE.Vector3(x, y, z), text, ms),
    flash: (type, id) => { if (type === 'dept') flashDept(id); },
    perf: () => ({ lowFx, reduced }),
    debug: () => [...avatars].map(([id, a]) => ({
      id, kind: a.kind,
      x: +a.g.position.x.toFixed(2), z: +a.g.position.z.toFixed(2),
      lx: a.label ? +a.label.position.x.toFixed(2) : null,
      ly: a.label ? +a.label.position.y.toFixed(2) : null,
      lz: a.label ? +a.label.position.z.toFixed(2) : null
    })),
    reset: () => { fitView(false); },
    zoom(delta) { want.zoom = Math.min(3.2, Math.max(0.65, want.zoom + delta)); },
    resize,
    dispose() {
      running = false;
      if (ro) ro.disconnect();
      window.removeEventListener('resize', resize);
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
        }
      });
      renderer.dispose();
    }
  };
}
