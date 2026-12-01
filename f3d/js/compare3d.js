// 3D Physical Transparent Rectangular Mold Boxes + Extracted Water-Filled 3D Fraction Pieces
// + Real Gravity-Horizontal Water Physics + Parabolic Waterfall Pouring into Identical 3D Glass Beakers!
(function (global) {
  'use strict';

  const THREE = global.THREE;
  const soundFX = new global.SoundFX();

  // Exact 3D Dimensions of the Identical Rectangular Mold Boxes
  const BOX_W = 3.5;
  const BOX_H = 2.1;
  const BOX_D = 0.92;
  const HALF_D = BOX_D / 2;
  const WATER_D = BOX_D - 0.12;
  const HALF_WD = WATER_D / 2;

  // Identical 3D Cylindrical Measuring Beakers
  const BEAKER_R = 1.05;
  const BEAKER_H = 2.45;
  const BEAKER_Y = -2.35; // floor of beaker
  const BOX_Y = 1.65;     // center of upper rectangular box
  const LEFT_X = -2.75;
  const RIGHT_X = 2.75;

  // Exact 3D Volume Conservation Constant:
  // Whole rectangle inner volume = BOX_W * BOX_H * WATER_D = 3.5 * 2.1 * 0.80 = 5.88
  // 1/2 volume = 2.94; Beaker cross-section = PI * R^2 * 0.94 ≈ 3.25
  // Wait: let's scale beaker inner radius so 1/2 fills beaker to ~84% (BEAKER_H * 0.84 = 2.06)!
  // Volume of 1/2 = 2.94 -> 2.94 / 2.06 = 1.427 -> R_eff ≈ 0.674, OR keep visually nice R = 1.02 and exact proportionality:
  // Height in beaker = (volume / maxHalfVolume) * (BEAKER_H * 0.86) -> 100% strictly proportional to exact 3D volume!
  const WHOLE_AREA = BOX_W * BOX_H;
  const MAX_BEAKER_WATER_H = BEAKER_H * 0.86; // height corresponding to 1/2 of the rectangle

  // =========================================================================
  // EXACT 2D CONVEX POLYGON HELPERS (CCW in box-local centered coordinates)
  // =========================================================================
  function rectPoly(x0, y0, w, h) {
    // Box local coords: x in [-BOX_W/2, +BOX_W/2], y in [-BOX_H/2, +BOX_H/2] (Y up!)
    return [
      { x: x0, y: y0 },
      { x: x0 + w, y: y0 },
      { x: x0 + w, y: y0 + h },
      { x: x0, y: y0 + h },
    ];
  }

  function makeVertStrips(n) {
    const out = [];
    const pw = BOX_W / n;
    for (let i = 0; i < n; i++) out.push(rectPoly(-BOX_W / 2 + i * pw, -BOX_H / 2, pw, BOX_H));
    return out;
  }

  function makeHorizStrips(n) {
    const out = [];
    const ph = BOX_H / n;
    // Top to bottom order for intuitive clicking
    for (let i = 0; i < n; i++) out.push(rectPoly(-BOX_W / 2, BOX_H / 2 - (i + 1) * ph, BOX_W, ph));
    return out;
  }

  function makeGrid(cols, rows) {
    const out = [];
    const pw = BOX_W / cols;
    const ph = BOX_H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out.push(rectPoly(-BOX_W / 2 + c * pw, BOX_H / 2 - (r + 1) * ph, pw, ph));
      }
    }
    return out;
  }

  function polygonArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return Math.abs(a) * 0.5;
  }

  function polygonCentroid(pts) {
    let cx = 0, cy = 0, a2 = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      const cr = p.x * q.y - q.x * p.y;
      a2 += cr;
      cx += (p.x + q.x) * cr;
      cy += (p.y + q.y) * cr;
    }
    if (Math.abs(a2) < 1e-6) return { x: 0, y: 0 };
    return { x: cx / (3 * a2), y: cy / (3 * a2) };
  }

  // Ensure CCW winding
  function ensureCCW(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      s += p.x * q.y - q.x * p.y;
    }
    return s < 0 ? [...pts].reverse() : pts;
  }

  // Sutherland-Hodgman half-plane clip: dot(p, u) <= h
  function clipHalfPlane(pts, ux, uy, h) {
    const out = [];
    const n = pts.length;
    if (n < 3) return out;
    let prev = pts[n - 1];
    let prevVal = prev.x * ux + prev.y * uy - h;
    let prevIn = prevVal <= 1e-7;
    for (let i = 0; i < n; i++) {
      const cur = pts[i];
      const curVal = cur.x * ux + cur.y * uy - h;
      const curIn = curVal <= 1e-7;
      if (curIn !== prevIn) {
        const denom = prevVal - curVal;
        const t = Math.abs(denom) > 1e-9 ? prevVal / denom : 0.5;
        out.push({ x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) });
      }
      if (curIn) out.push(cur);
      prev = cur;
      prevVal = curVal;
      prevIn = curIn;
    }
    return out;
  }

  // Inset a convex CCW polygon slightly inward so water never Z-fights with glass walls
  function insetPoly(pts, margin) {
    const c = polygonCentroid(pts);
    return pts.map((p) => {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const d = Math.hypot(dx, dy) || 1;
      const scale = Math.max(0.2, (d - margin) / d);
      return { x: c.x + dx * scale, y: c.y + dy * scale };
    });
  }

  // =========================================================================
  // EXACT EQUAL-AREA CUT CATALOG FOR 1/2 ~ 1/10 (3-4 distinct cuts each!)
  // =========================================================================
  const L = -BOX_W / 2;
  const R = BOX_W / 2;
  const B = -BOX_H / 2;
  const T = BOX_H / 2;

  const CUT_CATALOG = {
    2: [
      { id: 'v', name: '直切 2 份', defIdx: 0, pieces: () => makeVertStrips(2) },
      { id: 'h', name: '橫切 2 份', defIdx: 0, pieces: () => makeHorizStrips(2) },
      {
        id: 'diag',
        name: '斜對角切',
        defIdx: 0,
        pieces: () => [
          ensureCCW([{ x: L, y: B }, { x: R, y: T }, { x: L, y: T }]),
          ensureCCW([{ x: L, y: B }, { x: R, y: B }, { x: R, y: T }]),
        ],
      },
    ],
    3: [
      { id: 'v', name: '直切 3 份', defIdx: 1, pieces: () => makeVertStrips(3) },
      { id: 'h', name: '橫切 3 份', defIdx: 0, pieces: () => makeHorizStrips(3) },
      {
        id: 'tcut',
        name: '特別 T 字切',
        defIdx: 1,
        pieces: () => [
          rectPoly(L, B, BOX_W / 3, BOX_H),
          rectPoly(L + BOX_W / 3, 0, (2 * BOX_W) / 3, BOX_H / 2),
          rectPoly(L + BOX_W / 3, B, (2 * BOX_W) / 3, BOX_H / 2),
        ],
      },
    ],
    4: [
      { id: 'v', name: '直切 4 份', defIdx: 0, pieces: () => makeVertStrips(4) },
      { id: 'h', name: '橫切 4 份', defIdx: 0, pieces: () => makeHorizStrips(4) },
      { id: 'g22', name: '田字 2×2', defIdx: 0, pieces: () => makeGrid(2, 2) },
      {
        id: 'xdiag',
        name: '叉叉斜切',
        defIdx: 0,
        pieces: () => [
          ensureCCW([{ x: L, y: T }, { x: 0, y: 0 }, { x: R, y: T }]),
          ensureCCW([{ x: R, y: T }, { x: 0, y: 0 }, { x: R, y: B }]),
          ensureCCW([{ x: R, y: B }, { x: 0, y: 0 }, { x: L, y: B }]),
          ensureCCW([{ x: L, y: B }, { x: 0, y: 0 }, { x: L, y: T }]),
        ],
      },
    ],
    5: [
      { id: 'v', name: '直切 5 份', defIdx: 0, pieces: () => makeVertStrips(5) },
      { id: 'h', name: '橫切 5 份', defIdx: 0, pieces: () => makeHorizStrips(5) },
      {
        id: 'mix5',
        name: '特別混切',
        defIdx: 1,
        pieces: () => {
          const x0 = L + BOX_W / 5;
          const rw = (2 * BOX_W) / 5;
          const rh = BOX_H / 2;
          return [
            rectPoly(L, B, BOX_W / 5, BOX_H),
            rectPoly(x0, 0, rw, rh),
            rectPoly(x0 + rw, 0, rw, rh),
            rectPoly(x0, B, rw, rh),
            rectPoly(x0 + rw, B, rw, rh),
          ];
        },
      },
    ],
    6: [
      { id: 'v', name: '直切 6 份', defIdx: 0, pieces: () => makeVertStrips(6) },
      { id: 'h', name: '橫切 6 份', defIdx: 0, pieces: () => makeHorizStrips(6) },
      { id: 'g32', name: '3×2 格子', defIdx: 4, pieces: () => makeGrid(3, 2) },
      {
        id: 'tri6',
        name: '直條斜切',
        defIdx: 0,
        pieces: () => {
          const out = [];
          const pw = BOX_W / 3;
          for (let i = 0; i < 3; i++) {
            const x = L + i * pw;
            out.push(ensureCCW([{ x, y: B }, { x: x + pw, y: T }, { x, y: T }]));
            out.push(ensureCCW([{ x, y: B }, { x: x + pw, y: B }, { x: x + pw, y: T }]));
          }
          return out;
        },
      },
    ],
    7: [
      { id: 'v', name: '直切 7 份', defIdx: 0, pieces: () => makeVertStrips(7) },
      { id: 'h', name: '橫切 7 份', defIdx: 0, pieces: () => makeHorizStrips(7) },
      {
        id: 'mix7',
        name: '特別混切',
        defIdx: 1,
        pieces: () => {
          const x0 = L + BOX_W / 7;
          const rw = (2 * BOX_W) / 7;
          const rh = BOX_H / 2;
          const out = [rectPoly(L, B, BOX_W / 7, BOX_H)];
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              out.push(rectPoly(x0 + c * rw, r === 0 ? 0 : B, rw, rh));
            }
          }
          return out;
        },
      },
    ],
    8: [
      { id: 'v', name: '直切 8 份', defIdx: 0, pieces: () => makeVertStrips(8) },
      { id: 'h', name: '橫切 8 份', defIdx: 0, pieces: () => makeHorizStrips(8) },
      { id: 'g42', name: '4×2 格子', defIdx: 5, pieces: () => makeGrid(4, 2) },
      {
        id: 'tri8',
        name: '田字斜切',
        defIdx: 0,
        pieces: () => {
          const out = [];
          const pw = BOX_W / 2;
          const ph = BOX_H / 2;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 2; c++) {
              const x = L + c * pw;
              const y = r === 0 ? 0 : B;
              out.push(ensureCCW([{ x, y }, { x: x + pw, y: y + ph }, { x, y: y + ph }]));
              out.push(ensureCCW([{ x, y }, { x: x + pw, y }, { x: x + pw, y: y + ph }]));
            }
          }
          return out;
        },
      },
    ],
    9: [
      { id: 'v', name: '直切 9 份', defIdx: 0, pieces: () => makeVertStrips(9) },
      { id: 'h', name: '橫切 9 份', defIdx: 0, pieces: () => makeHorizStrips(9) },
      { id: 'g33', name: '九宮格 3×3', defIdx: 4, pieces: () => makeGrid(3, 3) },
    ],
    10: [
      { id: 'v', name: '直切 10 份', defIdx: 0, pieces: () => makeVertStrips(10) },
      { id: 'h', name: '橫切 10 份', defIdx: 0, pieces: () => makeHorizStrips(10) },
      { id: 'g52', name: '5×2 格子', defIdx: 0, pieces: () => makeGrid(5, 2) },
      { id: 'g25', name: '2×5 格子', defIdx: 0, pieces: () => makeGrid(2, 5) },
    ],
  };

  // =========================================================================
  // 3D EXTRUDED POLYGON & DYNAMIC GRAVITY WATER BUILDER (Zero Black Wedges!)
  // =========================================================================
  function buildCleanPrismGeometry(pts, halfDepth) {
    const m = pts.length;
    if (m < 3) return new THREE.BufferGeometry();
    let cx = 0, cy = 0;
    for (let i = 0; i < m; i++) { cx += pts[i].x; cy += pts[i].y; }
    cx /= m; cy /= m;

    const pos = [];
    const norm = [];
    // Front cap (+Z)
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      pos.push(cx, cy, halfDepth, p0.x, p0.y, halfDepth, p1.x, p1.y, halfDepth);
      norm.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    }
    // Back cap (-Z)
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      pos.push(cx, cy, -halfDepth, p1.x, p1.y, -halfDepth, p0.x, p0.y, -halfDepth);
      norm.push(0, 0, -1, 0, 0, -1, 0, 0, -1);
    }
    // Side walls
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      const ex = p1.x - p0.x, ey = p1.y - p0.y;
      const len = Math.hypot(ex, ey) || 1;
      const nx = ey / len, ny = -ex / len;
      pos.push(
        p0.x, p0.y, halfDepth, p0.x, p0.y, -halfDepth, p1.x, p1.y, halfDepth,
        p1.x, p1.y, halfDepth, p0.x, p0.y, -halfDepth, p1.x, p1.y, -halfDepth
      );
      norm.push(nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0, nx, ny, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    return geo;
  }

  function buildWireOutline(pts, halfDepth, colorHex, lineOpacity = 0.9) {
    const segs = [];
    const m = pts.length;
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      // Front edge
      segs.push(p0.x, p0.y, halfDepth, p1.x, p1.y, halfDepth);
      // Back edge
      segs.push(p0.x, p0.y, -halfDepth, p1.x, p1.y, -halfDepth);
      // Corner depth edge
      segs.push(p0.x, p0.y, -halfDepth, p0.x, p0.y, halfDepth);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: lineOpacity })
    );
  }

  // =========================================================================
  // ONE COMPLETE 3D EXPERIMENT STATION (Upper Box + Extracted Piece + Glass Beaker)
  // =========================================================================
  class FractionPourStation {
    constructor(sideKey, xPos) {
      this.sideKey = sideKey; // 'left' | 'right'
      this.xPos = xPos;
      this.tiltSign = sideKey === 'left' ? -1 : 1; // Left tilts clockwise (-Z toward center/down), Right tilts CCW (+Z)

      this.n = 3;
      this.cutIndex = sideKey === 'left' ? 0 : 2;
      this.pieceIndex = 1;

      // Extraction & Tilt Physics State
      this.extracted = false;
      this.extractProgress = 0; // 0 = inside box, 1 = pulled out in front above beaker
      this.targetTiltDeg = 0;   // 0..115 degrees
      this.tiltDeg = 0;
      this.prevTiltDeg = 0;
      this.sloshAngle = 0;
      this.sloshVel = 0;

      // Water Volumes (fraction of WHOLE_AREA: full piece = 1/n)
      this.pieceFillRatio = 0;   // 0..1 of this piece's capacity
      this.beakerVolume = 0;     // 0..0.5 (fraction of WHOLE_AREA!)
      this.fillingPiece = false;

      // Beaker slosh
      this.beakerShakeTime = 0;
      this.beakerShakeDur = 0;
      this.beakerSlosh = 0;
      this.beakerSloshVel = 0;

      this.root = new THREE.Group();
      this.root.position.set(xPos, 0, 0);

      // 1. Upper 3D Transparent Rectangular Box Group
      this.boxGroup = new THREE.Group();
      this.boxGroup.position.set(0, BOX_Y, 0);
      this.root.add(this.boxGroup);
      this.pieceHitMeshes = [];

      // 2. Extracted 3D Water-Filled Glass Piece Group (slides out & tilts to pour!)
      this.pieceGroup = new THREE.Group();
      this.pieceGroup.position.set(0, BOX_Y, 0);
      this.root.add(this.pieceGroup);
      this.piecePolyLocal = []; // polygon centered at pieceGroup origin!
      this.pieceWaterInset = [];
      this.pieceCentroidOffset = { x: 0, y: 0 };

      this.pieceWaterMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.24,
        roughness: 0.1,
        metalness: 0.04,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });
      this.pieceWaterMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.pieceWaterMat);
      this.pieceWaterMesh.visible = false;
      this.pieceWaterMesh.renderOrder = 3;
      this.pieceGroup.add(this.pieceWaterMesh);

      this.pieceMeniscusMesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
      );
      this.pieceMeniscusMesh.visible = false;
      this.pieceMeniscusMesh.renderOrder = 4;
      this.pieceGroup.add(this.pieceMeniscusMesh);

      this.pieceShellGroup = new THREE.Group();
      this.pieceGroup.add(this.pieceShellGroup);

      // 3. 3D Parabolic Waterfall Stream + Droplets
      this.streamMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.32,
        roughness: 0.08,
        transparent: true,
        opacity: 0.86,
      });
      this.streamMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.streamMat);
      this.streamMesh.visible = false;
      this.streamMesh.renderOrder = 5;
      this.root.add(this.streamMesh);

      this._initDroplets();
      this._buildBeaker();
      this.rebuildGeometry();
    }

    _initDroplets() {
      const count = 36;
      this._drops = [];
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        this._drops.push({ active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35 });
        arr[i * 3 + 1] = -20;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      this.droplets = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.13, transparent: true, opacity: 0.9, depthWrite: false })
      );
      this.droplets.renderOrder = 6;
      this.root.add(this.droplets);
    }

    _spawnDrop(x, y, z, vx, vy, vz) {
      for (let i = 0; i < this._drops.length; i++) {
        const d = this._drops[i];
        if (!d.active) {
          d.active = true;
          d.x = x; d.y = y; d.z = z;
          d.vx = vx; d.vy = vy; d.vz = vz;
          d.life = 0;
          d.maxLife = 0.22 + Math.random() * 0.22;
          return;
        }
      }
    }

    _buildBeaker() {
      this.beakerGroup = new THREE.Group();
      this.beakerGroup.position.set(0, BEAKER_Y, 0);
      this.root.add(this.beakerGroup);

      // Soft contact shadow under beaker
      const sc = document.createElement('canvas');
      sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      const sg = sctx.createRadialGradient(64, 64, 12, 64, 64, 60);
      sg.addColorStop(0, 'rgba(15,23,42,0.22)');
      sg.addColorStop(1, 'rgba(15,23,42,0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(BEAKER_R * 2.8, BEAKER_R * 2.8),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -0.02;
      this.beakerGroup.add(shadow);

      // Beaker solid glass floor
      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(BEAKER_R, BEAKER_R, 0.08, 48),
        new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.25, metalness: 0.05 })
      );
      floor.position.y = 0.04;
      this.beakerGroup.add(floor);

      // Transparent cylindrical glass wall
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(BEAKER_R, BEAKER_R, BEAKER_H, 48, 1, true),
        new THREE.MeshPhysicalMaterial({
          color: 0xf0f9ff,
          roughness: 0.06,
          metalness: 0.04,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      wall.position.y = 0.08 + BEAKER_H / 2;
      wall.renderOrder = 6;
      this.beakerGroup.add(wall);

      // Crisp glass rim & base ring
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.2 });
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(BEAKER_R, 0.04, 12, 48), rimMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.08 + BEAKER_H;
      this.beakerGroup.add(topRim);

      const botRim = new THREE.Mesh(new THREE.TorusGeometry(BEAKER_R, 0.035, 10, 48), rimMat);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = 0.06;
      this.beakerGroup.add(botRim);

      // Subtle graduation tick rings on the glass beaker (matching 1/10 intervals!)
      const tickMat = new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.38 });
      for (let i = 1; i <= 5; i++) {
        const y = 0.08 + (MAX_BEAKER_WATER_H * i) / 5;
        const tick = new THREE.Mesh(new THREE.TorusGeometry(BEAKER_R + 0.008, 0.011, 6, 48, Math.PI * 0.45), tickMat);
        tick.rotation.x = Math.PI / 2;
        tick.rotation.z = Math.PI * 0.275;
        tick.position.y = y;
        this.beakerGroup.add(tick);
      }

      // 3D Cylindrical Beaker Water Mesh (scales cleanly in Y + tilts surface slightly when sloshing!)
      this.beakerWaterGroup = new THREE.Group();
      this.beakerWaterGroup.position.y = 0.08;
      this.beakerGroup.add(this.beakerWaterGroup);

      const wCylGeo = new THREE.CylinderGeometry(BEAKER_R - 0.06, BEAKER_R - 0.06, 1.0, 44);
      wCylGeo.translate(0, 0.5, 0);
      this.beakerWaterMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        roughness: 0.1,
        metalness: 0.04,
        transparent: true,
        opacity: 0.86,
      });
      this.beakerWaterMesh = new THREE.Mesh(wCylGeo, this.beakerWaterMat);
      this.beakerWaterMesh.visible = false;
      this.beakerWaterMesh.renderOrder = 3;
      this.beakerWaterGroup.add(this.beakerWaterMesh);

      // Sparkling top meniscus disc on beaker water
      this.beakerSurfaceDisc = new THREE.Mesh(
        new THREE.CircleGeometry(BEAKER_R - 0.06, 44),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      this.beakerSurfaceDisc.rotation.x = -Math.PI / 2;
      this.beakerSurfaceDisc.visible = false;
      this.beakerSurfaceDisc.renderOrder = 4;
      this.beakerWaterGroup.add(this.beakerSurfaceDisc);

      // Glowing waterline ring indicator (turns emerald when equal!)
      this.levelRing = new THREE.Mesh(
        new THREE.TorusGeometry(BEAKER_R + 0.04, 0.028, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0x059669 })
      );
      this.levelRing.rotation.x = Math.PI / 2;
      this.levelRing.visible = false;
      this.beakerGroup.add(this.levelRing);
    }

    getBeakerWaterHeight() {
      // Exact proportional height: volume = 0.5 (1/2 of rectangle) -> MAX_BEAKER_WATER_H
      return Math.min(BEAKER_H - 0.12, (this.beakerVolume / 0.5) * MAX_BEAKER_WATER_H);
    }

    getBeakerWaterWorldY() {
      return BEAKER_Y + 0.08 + this.getBeakerWaterHeight();
    }

    // Rebuild 3D Rectangular Box & Selected Piece Geometry when fraction/cut changes
    rebuildGeometry() {
      // Clear old upper box children
      while (this.boxGroup.children.length > 0) {
        const ch = this.boxGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
      }
      this.pieceHitMeshes = [];

      // Clear old extracted piece shell
      while (this.pieceShellGroup.children.length > 0) {
        const ch = this.pieceShellGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
      }

      const cuts = CUT_CATALOG[this.n];
      if (this.cutIndex >= cuts.length) this.cutIndex = 0;
      const cutDef = cuts[this.cutIndex];
      const polys = cutDef.pieces();
      if (this.pieceIndex >= polys.length) this.pieceIndex = 0;

      // Outer 3D rectangular acrylic frame outline
      const outerRect = rectPoly(L, B, BOX_W, BOX_H);
      this.boxGroup.add(buildWireOutline(outerRect, HALF_D, 0x1e293b, 1.0));

      // Subtle pastel-green back glass plate on the upper rectangular mold
      const backPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(BOX_W, BOX_H),
        new THREE.MeshStandardMaterial({
          color: 0xe7f4d2,
          roughness: 0.45,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
        })
      );
      backPlate.position.z = -HALF_D;
      this.boxGroup.add(backPlate);

      // Build each cut chamber inside the upper 3D box
      polys.forEach((pts, idx) => {
        const isSel = idx === this.pieceIndex;
        // Partition outline
        this.boxGroup.add(buildWireOutline(pts, HALF_D - 0.01, isSel ? 0x059669 : 0x475569, isSel ? 1.0 : 0.65));

        // Translucent chamber fill (if selected & not yet extracted, highlighted soft matcha-green!)
        const fillMat = new THREE.MeshPhysicalMaterial({
          color: isSel ? 0xbef264 : 0xffffff,
          roughness: 0.25,
          transparent: true,
          opacity: isSel ? (this.extracted ? 0.08 : 0.42) : 0.14,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const fillGeo = buildCleanPrismGeometry(insetPoly(pts, 0.025), HALF_D - 0.03);
        const fillMesh = new THREE.Mesh(fillGeo, fillMat);
        fillMesh.userData = { kind: 'piece', station: this, pieceIndex: idx };
        fillMesh.renderOrder = 1;
        this.boxGroup.add(fillMesh);
        this.pieceHitMeshes.push(fillMesh);
      });

      // Build the Extracted 3D Hollow Glass Piece (centered at its own centroid for smooth 3D tilting!)
      const selPoly = polys[this.pieceIndex];
      const cen = polygonCentroid(selPoly);
      this.pieceCentroidOffset = cen;
      this.piecePolyLocal = selPoly.map((p) => ({ x: p.x - cen.x, y: p.y - cen.y }));
      this.pieceRadius = this.piecePolyLocal.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y)), 0.6);
      this.pieceWaterInset = insetPoly(this.piecePolyLocal, 0.035);
      this.pieceMaxArea = polygonArea(this.pieceWaterInset);

      // Glass walls of the extracted piece
      const glassGeo = buildCleanPrismGeometry(this.piecePolyLocal, HALF_D);
      const glassMesh = new THREE.Mesh(
        glassGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      glassMesh.renderOrder = 5;
      this.pieceShellGroup.add(glassMesh);

      // Crisp glowing rim outline on the extracted 3D piece
      const outlineColor = this.sideKey === 'left' ? 0xd97706 : 0x059669;
      this.pieceShellGroup.add(buildWireOutline(this.piecePolyLocal, HALF_D + 0.005, outlineColor, 1.0));
    }

    resetWater() {
      this.extracted = false;
      this.targetTiltDeg = 0;
      this.pieceFillRatio = 0;
      this.beakerVolume = 0;
      this.fillingPiece = false;
      this.streamMesh.visible = false;
      this.levelRing.visible = false;
      this.rebuildGeometry();
    }

    pullAndFill() {
      this.extracted = true;
      this.targetTiltDeg = 0;
      this.beakerVolume = 0;
      this.levelRing.visible = false;
      this.fillingPiece = true;
      this.rebuildGeometry();
    }

    triggerBeakerShake() {
      this.beakerShakeTime = 0;
      this.beakerShakeDur = 0.85;
      this.beakerSloshVel += (Math.random() > 0.5 ? 1 : -1) * 2.2;
      if (this.beakerVolume > 0.01) soundFX.playSlosh();
    }

    // Update 3D water inside the tilted extracted piece (stays strictly horizontal to gravity!)
    _updatePieceWaterMesh(rotZ, time) {
      if (this.pieceFillRatio <= 0.004 || !this.pieceWaterInset.length) {
        this.pieceWaterMesh.visible = false;
        this.pieceMeniscusMesh.visible = false;
        return;
      }

      const visRot = rotZ + this.sloshAngle;
      const ux = Math.sin(visRot);
      const uy = Math.cos(visRot);
      const poly = this.pieceWaterInset;

      let minH = Infinity, maxH = -Infinity;
      for (let i = 0; i < poly.length; i++) {
        const d = poly[i].x * ux + poly[i].y * uy;
        if (d < minH) minH = d;
        if (d > maxH) maxH = d;
      }

      const targetArea = this.pieceMaxArea * Math.min(1, this.pieceFillRatio);
      let clipped;
      let surfH = maxH;
      if (this.pieceFillRatio >= 0.992) {
        clipped = poly;
      } else {
        let lo = minH, hi = maxH;
        for (let iter = 0; iter < 12; iter++) {
          const mid = 0.5 * (lo + hi);
          const c = clipHalfPlane(poly, ux, uy, mid);
          const a = c.length >= 3 ? polygonArea(c) : 0;
          if (a < targetArea) lo = mid;
          else hi = mid;
        }
        surfH = 0.5 * (lo + hi);
        clipped = clipHalfPlane(poly, ux, uy, surfH);
      }

      if (clipped.length < 3) {
        this.pieceWaterMesh.visible = false;
        this.pieceMeniscusMesh.visible = false;
        return;
      }

      this.pieceWaterMesh.visible = true;
      const newGeo = buildCleanPrismGeometry(clipped, HALF_WD);
      if (this.pieceWaterMesh.geometry) this.pieceWaterMesh.geometry.dispose();
      this.pieceWaterMesh.geometry = newGeo;

      // Bright top surface meniscus bar along the free water surface
      const surfPts = [];
      for (let i = 0; i < clipped.length; i++) {
        const p0 = clipped[i];
        const p1 = clipped[(i + 1) % clipped.length];
        if (
          this.pieceFillRatio < 0.99 &&
          Math.abs(p0.x * ux + p0.y * uy - surfH) < 0.02 &&
          Math.abs(p1.x * ux + p1.y * uy - surfH) < 0.02
        ) {
          surfPts.push([p0, p1]);
        }
      }
      if (surfPts.length > 0) {
        this.pieceMeniscusMesh.visible = true;
        const mPos = [];
        surfPts.forEach(([p0, p1]) => {
          mPos.push(
            p0.x, p0.y, HALF_WD + 0.01, p0.x, p0.y, -HALF_WD - 0.01, p1.x, p1.y, HALF_WD + 0.01,
            p1.x, p1.y, HALF_WD + 0.01, p0.x, p0.y, -HALF_WD - 0.01, p1.x, p1.y, -HALF_WD - 0.01
          );
        });
        const mGeo = new THREE.BufferGeometry();
        mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
        if (this.pieceMeniscusMesh.geometry) this.pieceMeniscusMesh.geometry.dispose();
        this.pieceMeniscusMesh.geometry = mGeo;
      } else {
        this.pieceMeniscusMesh.visible = false;
      }
    }

    // Find lowest pouring lip of the tilted 3D piece (in station local space!)
    _getPourLipPosition(rotZ) {
      const cosR = Math.cos(rotZ);
      const sinR = Math.sin(rotZ);
      let bestX = 0, bestY = Infinity;
      const px = this.pieceGroup.position.x;
      const py = this.pieceGroup.position.y;
      const pz = this.pieceGroup.position.z;
      this.piecePolyLocal.forEach((p) => {
        const wx = px + p.x * cosR - p.y * sinR;
        const wy = py + p.x * sinR + p.y * cosR;
        if (wy < bestY) {
          bestY = wy;
          bestX = wx;
        }
      });
      return new THREE.Vector3(bestX, bestY, pz);
    }

    update(dt, elapsed) {
      const safeDt = Math.min(0.06, Math.max(0.001, dt));

      // 1. Animate extraction from upper box -> hovering cleanly above the 3D beaker!
      const targetExt = this.extracted ? 1 : 0;
      this.extractProgress += (targetExt - this.extractProgress) * (1 - Math.exp(-7.5 * safeDt));
      const ep = this.extractProgress;

      // Start position (exact spot inside the upper box) -> Hover position right above beaker rim!
      const startX = this.pieceCentroidOffset.x;
      const startY = BOX_Y + this.pieceCentroidOffset.y;
      const startZ = 0;

      // Hover position cleared safely above beaker rim by exact pieceRadius so it NEVER clips into the beaker!
      const hoverX = this.tiltSign < 0 ? -0.42 : 0.42;
      const hoverY = Math.min(BOX_Y - 0.15, BEAKER_Y + BEAKER_H + (this.pieceRadius || 0.9) + 0.34);
      const hoverZ = 0.72; // pulled slightly forward in 3D space so it never collides with upper box either!

      this.pieceGroup.visible = ep > 0.02 || this.pieceFillRatio > 0.01;
      this.pieceGroup.position.set(
        startX + (hoverX - startX) * ep,
        startY + (hoverY - startY) * ep,
        startZ + (hoverZ - startZ) * ep
      );

      // 2. Animate tilt angle & internal sloshing
      this.tiltDeg += (this.targetTiltDeg - this.tiltDeg) * (1 - Math.exp(-8.5 * safeDt));
      const rotZ = THREE.MathUtils.degToRad(this.tiltDeg) * this.tiltSign;
      this.pieceGroup.rotation.z = rotZ;

      const angVel = (this.tiltDeg - this.prevTiltDeg) * 0.02 / safeDt;
      this.prevTiltDeg = this.tiltDeg;
      this.sloshVel += (-26 * this.sloshAngle - 3.8 * this.sloshVel - angVel * 0.4) * safeDt;
      this.sloshAngle = Math.max(-0.32, Math.min(0.32, this.sloshAngle + this.sloshVel * safeDt));

      // 3. Animated filling inside the extracted 3D piece
      let flowAudio = 0;
      if (this.fillingPiece) {
        if (this.pieceFillRatio < 1.0) {
          this.pieceFillRatio = Math.min(1.0, this.pieceFillRatio + 1.35 * safeDt);
          flowAudio = Math.max(flowAudio, 0.55);
        } else {
          this.fillingPiece = false;
          soundFX.playSnap();
        }
      }

      // 4. REAL GRAVITY POURING PHYSICS!
      // Water begins spilling out once tilt exceeds ~28 deg; steeper tilt pours faster and drains completely!
      const pieceTotalVol = 1 / this.n;
      let pouringNow = false;
      if (this.extracted && ep > 0.72 && this.tiltDeg > 28 && this.pieceFillRatio > 0.002) {
        // Max remaining fill ratio that can stay inside the cup at angle tiltDeg:
        // At 28° -> holds ~100%; at 105° -> holds 0%!
        const maxHoldRatio = Math.max(0, 1 - (this.tiltDeg - 28) / 74);
        if (this.pieceFillRatio > maxHoldRatio) {
          pouringNow = true;
          const excess = this.pieceFillRatio - maxHoldRatio;
          const drainRate = Math.max(0.65, excess * 2.4); // drains cleanly in ~1s at 110 deg!
          let dRatio = Math.min(excess, drainRate * safeDt);
          if (this.pieceFillRatio - dRatio < 0.015 && this.tiltDeg >= 95) {
            dRatio = this.pieceFillRatio; // drain last drop cleanly!
          }
          this.pieceFillRatio -= dRatio;
          this.beakerVolume = Math.min(pieceTotalVol, this.beakerVolume + dRatio * pieceTotalVol);
          this.beakerSloshVel += (Math.sin(elapsed * 18) * 1.4) * safeDt;
          flowAudio = Math.max(flowAudio, 0.85);
        }
      }

      // 5. Render 3D Parabolic Gravity Waterfall Stream from exact pouring lip into beaker!
      if (pouringNow) {
        const lip = this._getPourLipPosition(rotZ);
        const targetY = BEAKER_Y + 0.08 + this.getBeakerWaterHeight();
        const endPt = new THREE.Vector3(0, targetY, 0);
        // Parabolic gravity bend: leaves lip slightly horizontally, curves smoothly down into beaker center!
        const ctrlPt = new THREE.Vector3(
          lip.x * 0.42,
          Math.max(targetY + 0.3, lip.y - 0.25),
          lip.z * 0.5
        );
        const curve = new THREE.QuadraticBezierCurve3(lip, ctrlPt, endPt);
        const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.075 + 0.012 * Math.sin(elapsed * 26), 10, false);
        if (this.streamMesh.geometry) this.streamMesh.geometry.dispose();
        this.streamMesh.geometry = tubeGeo;
        this.streamMesh.visible = true;

        // Spawn splash droplets at beaker water surface impact!
        if (Math.random() < 0.65) {
          const ang = Math.random() * Math.PI * 2;
          this._spawnDrop(
            Math.cos(ang) * 0.14,
            targetY + 0.04,
            Math.sin(ang) * 0.14,
            Math.cos(ang) * (0.5 + Math.random() * 0.7),
            0.9 + Math.random() * 0.8,
            Math.sin(ang) * (0.5 + Math.random() * 0.7)
          );
        }
      } else {
        this.streamMesh.visible = false;
      }

      // 6. Update 3D water mesh inside the tilted piece
      this._updatePieceWaterMesh(rotZ, elapsed);

      // 7. Update 3D Beaker Shake & Cylindrical Water Height + Slosh
      if (this.beakerShakeDur > 0 && this.beakerShakeTime < this.beakerShakeDur) {
        this.beakerShakeTime += safeDt;
        const p = this.beakerShakeTime / this.beakerShakeDur;
        const env = Math.sin(Math.PI * Math.min(1, p)) * Math.exp(-p * 1.5);
        this.beakerGroup.rotation.z = Math.sin(this.beakerShakeTime * 26) * 0.08 * env;
        this.beakerGroup.position.x = Math.sin(this.beakerShakeTime * 26) * 0.09 * env;
      } else {
        this.beakerGroup.rotation.z *= 0.85;
        this.beakerGroup.position.x *= 0.85;
      }

      this.beakerSloshVel += (-22 * this.beakerSlosh - 3.4 * this.beakerSloshVel) * safeDt;
      this.beakerSlosh += this.beakerSloshVel * safeDt;

      const bh = this.getBeakerWaterHeight();
      if (bh > 0.015) {
        this.beakerWaterMesh.visible = true;
        this.beakerSurfaceDisc.visible = true;
        this.beakerWaterMesh.scale.y = bh;
        this.beakerSurfaceDisc.position.y = bh + 0.008;
        this.beakerSurfaceDisc.rotation.y = this.beakerSlosh * 0.5;
        this.beakerSurfaceDisc.rotation.x = -Math.PI / 2 + Math.sin(elapsed * 5) * 0.015 + this.beakerSlosh * 0.12;
      } else {
        this.beakerWaterMesh.visible = false;
        this.beakerSurfaceDisc.visible = false;
      }

      // 8. Update 3D splash droplets
      const dPos = this.droplets.geometry.attributes.position.array;
      for (let i = 0; i < this._drops.length; i++) {
        const d = this._drops[i];
        if (d.active) {
          d.life += safeDt;
          if (d.life >= d.maxLife) {
            d.active = false;
            dPos[i * 3 + 1] = -20;
          } else {
            d.vy -= 6.5 * safeDt;
            d.x += d.vx * safeDt;
            d.y += d.vy * safeDt;
            d.z += d.vz * safeDt;
            dPos[i * 3] = d.x;
            dPos[i * 3 + 1] = Math.max(BEAKER_Y + 0.12, d.y);
            dPos[i * 3 + 2] = d.z;
          }
        }
      }
      this.droplets.geometry.attributes.position.needsUpdate = true;

      return flowAudio;
    }
  }

  // =========================================================================
  // THREE.JS SCENE & APP CONTROLLER
  // =========================================================================
  const canvasHost = document.getElementById('canvas-3d');
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    36,
    canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight),
    0.1,
    100
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  canvasHost.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 6.5;
  controls.maxDistance = 22;
  controls.enablePan = false;

  // Bright studio lighting
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0));
  const keyLight = new THREE.DirectionalLight(0xfffbeb, 0.9);
  keyLight.position.set(6, 10, 10);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.55);
  rimLight.position.set(-7, 5, -6);
  scene.add(rimLight);

  // Clean lab table surface underneath the two 3D beakers
  const tableGrid = new THREE.GridHelper(32, 32, 0xcbd5e1, 0xe2e8f0);
  tableGrid.position.y = BEAKER_Y - 0.04;
  tableGrid.material.transparent = true;
  tableGrid.material.opacity = 0.45;
  scene.add(tableGrid);

  // Create Left & Right 3D Pour Stations
  const leftStation = new FractionPourStation('left', LEFT_X);
  const rightStation = new FractionPourStation('right', RIGHT_X);
  scene.add(leftStation.root);
  scene.add(rightStation.root);

  // 3D Glowing Horizontal Comparison Bar spanning across BOTH 3D Glass Beakers!
  const compLinePts = [new THREE.Vector3(LEFT_X - BEAKER_R - 0.25, 0, 0), new THREE.Vector3(RIGHT_X + BEAKER_R + 0.25, 0, 0)];
  const compLineGeo = new THREE.BufferGeometry().setFromPoints(compLinePts);
  const compLine = new THREE.Line(
    compLineGeo,
    new THREE.LineDashedMaterial({ color: 0x059669, dashSize: 0.24, gapSize: 0.14 })
  );
  compLine.computeLineDistances();
  compLine.visible = false;
  scene.add(compLine);

  // Camera framing
  let camAnim = null;
  function resetCamera(immediate = false) {
    const pos = new THREE.Vector3(0, 0.85, 11.8);
    const target = new THREE.Vector3(0, -0.05, 0);
    if (immediate) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      camAnim = null;
    } else {
      camAnim = {
        startPos: camera.position.clone(),
        endPos: pos,
        startTarget: controls.target.clone(),
        endTarget: target,
        t: 0,
        dur: 0.5,
      };
    }
  }
  resetCamera(true);

  // --- UI References ---
  const sharedFracBar = document.getElementById('shared-frac-bar');
  const sharedFracPills = document.getElementById('shared-frac-pills');
  const leftTitleTag = document.getElementById('left-title-tag');
  const rightTitleTag = document.getElementById('right-title-tag');
  const selLeftN = document.getElementById('sel-left-n');
  const selRightN = document.getElementById('sel-right-n');
  const leftCutPills = document.getElementById('left-cut-pills');
  const rightCutPills = document.getElementById('right-cut-pills');
  const storyBanner = document.getElementById('story-banner');
  const storyPill = document.getElementById('story-pill');
  const storyText = document.getElementById('story-text');
  const verdictBadge = document.getElementById('verdict-badge');
  const vbSym = document.getElementById('vb-sym');
  const vbTitle = document.getElementById('vb-title');
  const vbDesc = document.getElementById('vb-desc');

  const btnPullFill = document.getElementById('btn-pull-fill');
  const btnAutoPour = document.getElementById('btn-auto-pour');
  const sliderPour = document.getElementById('slider-pour');
  const tiltDegLabel = document.getElementById('tilt-deg');
  const btnShake = document.getElementById('btn-shake');
  const btnReset = document.getElementById('btn-reset');
  const btnSound = document.getElementById('btn-sound');

  let appMode = 'same'; // 'same' | 'diff'
  let sharedN = 3;
  let autoPourTimers = [];
  let verdictShown = false;

  function setStory(pill, text, tone = 'info') {
    storyPill.textContent = pill;
    storyText.textContent = text;
    storyBanner.classList.remove('tone-success', 'tone-warn');
    if (tone === 'success') storyBanner.classList.add('tone-success');
    if (tone === 'warn') storyBanner.classList.add('tone-warn');
  }

  function clearAutoTimers() {
    autoPourTimers.forEach((id) => clearTimeout(id));
    autoPourTimers = [];
    btnAutoPour.disabled = false;
  }

  const stageHint = document.querySelector('.stage-hint');

  function hideVerdict() {
    verdictShown = false;
    verdictBadge.classList.add('hidden');
    if (stageHint) stageHint.style.opacity = '1';
    compLine.visible = false;
    leftStation.levelRing.visible = false;
    rightStation.levelRing.visible = false;
  }

  function checkAndShowVerdict() {
    if (verdictShown) return;
    // Show verdict once BOTH extracted pieces have poured virtually all their water into the beakers!
    if (
      leftStation.extracted &&
      rightStation.extracted &&
      leftStation.pieceFillRatio < 0.04 &&
      rightStation.pieceFillRatio < 0.04 &&
      leftStation.beakerVolume > 0.05 &&
      rightStation.beakerVolume > 0.05
    ) {
      verdictShown = true;
      if (stageHint) stageHint.style.opacity = '0';
      const hL = leftStation.getBeakerWaterHeight();
      const hR = rightStation.getBeakerWaterHeight();
      const isEq = leftStation.n === rightStation.n;

      leftStation.levelRing.position.y = 0.08 + hL;
      rightStation.levelRing.position.y = 0.08 + hR;
      leftStation.levelRing.material.color.setHex(isEq ? 0x059669 : 0xe11d48);
      rightStation.levelRing.material.color.setHex(isEq ? 0x059669 : 0xe11d48);
      leftStation.levelRing.visible = true;
      rightStation.levelRing.visible = true;

      if (isEq) {
        compLine.position.y = leftStation.getBeakerWaterWorldY();
        compLine.visible = true;
        verdictBadge.className = 'verdict-badge';
        vbSym.textContent = '＝';
        vbTitle.textContent = '兩杯水量一模一樣多！';
        vbDesc.textContent = `形狀不同沒關係，只要都是同一個長方形平分的 1/${leftStation.n}，裝起來的水一樣多！`;
        setStory(
          '✨ 水位完全一樣高！',
          `你看那條綠色水平線！不同切法的 1/${leftStation.n} 倒出來水量一模一樣，代表它們面積完全一樣大！`,
          'success'
        );
      } else {
        const leftBigger = leftStation.n < rightStation.n;
        verdictBadge.className = 'verdict-badge is-diff';
        vbSym.textContent = leftBigger ? '＞' : '＜';
        vbTitle.textContent = leftBigger ? '左邊水量比較多！' : '右邊水量比較多！';
        vbDesc.textContent = `1/${leftStation.n} ${leftBigger ? '>' : '<'} 1/${rightStation.n}（切越多份、分母越大，裝到的水就越少！）`;
        setStory(
          `水位高低一眼看出！1/${leftStation.n} ${leftBigger ? '>' : '<'} 1/${rightStation.n}`,
          `切越細（分母越大），每一塊裝的水就越少！可以拖曳畫面 360° 旋轉從側面看兩個立體量杯！`,
          'warn'
        );
      }
      soundFX.playFullChime();
    }
  }

  function renderCutPillsFor(station, containerEl, titleEl, sideLabel) {
    const cuts = CUT_CATALOG[station.n];
    if (station.cutIndex >= cuts.length) station.cutIndex = 0;
    titleEl.textContent = `${sideLabel} 1/${station.n}`;
    containerEl.innerHTML = '';
    cuts.forEach((cut, idx) => {
      const btn = document.createElement('button');
      btn.className = 'cut-pill' + (idx === station.cutIndex ? ' active' : '');
      btn.textContent = cut.name;
      btn.addEventListener('click', () => {
        clearAutoTimers();
        hideVerdict();
        station.cutIndex = idx;
        station.pieceIndex = cut.defIdx;
        station.resetWater();
        sliderPour.value = '0';
        tiltDegLabel.textContent = '0°';
        soundFX.playSlice();
        renderCutPillsFor(station, containerEl, titleEl, sideLabel);
        setStory(
          `換成「${cut.name}」`,
          `形狀變不一樣了！點「💧 取出裝滿水」再傾斜倒進 3D 量杯，看看水量一不一樣！`
        );
      });
      containerEl.appendChild(btn);
    });
  }

  function initSelectors() {
    sharedFracPills.innerHTML = '';
    selLeftN.innerHTML = '';
    selRightN.innerHTML = '';

    for (let n = 2; n <= 10; n++) {
      const btn = document.createElement('button');
      btn.className = 'frac-pill-btn' + (n === sharedN ? ' active' : '');
      btn.dataset.n = String(n);
      btn.textContent = `1/${n}`;
      btn.addEventListener('click', () => selectSharedN(n));
      sharedFracPills.appendChild(btn);

      [selLeftN, selRightN].forEach((sel) => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = `1/${n}`;
        sel.appendChild(opt);
      });
    }

    selLeftN.addEventListener('change', () => {
      clearAutoTimers();
      hideVerdict();
      leftStation.n = Number(selLeftN.value);
      leftStation.cutIndex = 0;
      leftStation.pieceIndex = CUT_CATALOG[leftStation.n][0].defIdx;
      leftStation.resetWater();
      sliderPour.value = '0';
      tiltDegLabel.textContent = '0°';
      soundFX.playSlice();
      renderCutPillsFor(leftStation, leftCutPills, leftTitleTag, '左盒');
    });

    selRightN.addEventListener('change', () => {
      clearAutoTimers();
      hideVerdict();
      rightStation.n = Number(selRightN.value);
      const cuts = CUT_CATALOG[rightStation.n];
      rightStation.cutIndex = cuts.length >= 3 ? 2 : 1;
      rightStation.pieceIndex = cuts[rightStation.cutIndex].defIdx;
      rightStation.resetWater();
      sliderPour.value = '0';
      tiltDegLabel.textContent = '0°';
      soundFX.playSlice();
      renderCutPillsFor(rightStation, rightCutPills, rightTitleTag, '右盒');
    });
  }

  function selectSharedN(n) {
    clearAutoTimers();
    hideVerdict();
    sharedN = n;
    document.querySelectorAll('.frac-pill-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.n) === n);
    });

    const cuts = CUT_CATALOG[n];
    leftStation.n = n;
    rightStation.n = n;
    leftStation.cutIndex = 0;
    rightStation.cutIndex = cuts.length >= 3 ? 2 : 1;
    leftStation.pieceIndex = cuts[leftStation.cutIndex].defIdx;
    rightStation.pieceIndex = cuts[rightStation.cutIndex].defIdx;
    leftStation.resetWater();
    rightStation.resetWater();
    selLeftN.value = String(n);
    selRightN.value = String(n);
    sliderPour.value = '0';
    tiltDegLabel.textContent = '0°';

    soundFX.playSlice();
    renderCutPillsFor(leftStation, leftCutPills, leftTitleTag, '左盒');
    renderCutPillsFor(rightStation, rightCutPills, rightTitleTag, '右盒');

    setStory(
      `同一個長方形切 1/${n}`,
      `左邊用「${cuts[leftStation.cutIndex].name}」、右邊用「${cuts[rightStation.cutIndex].name}」！按「🫗 自動傾斜倒水」或拖曳滑桿親手倒進量杯！`
    );
  }

  function setAppMode(mode) {
    clearAutoTimers();
    hideVerdict();
    appMode = mode;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });

    if (mode === 'same') {
      sharedFracBar.classList.remove('hidden');
      selLeftN.classList.add('hidden');
      selRightN.classList.add('hidden');
      selectSharedN(sharedN);
    } else {
      sharedFracBar.classList.add('hidden');
      selLeftN.classList.remove('hidden');
      selRightN.classList.remove('hidden');
      leftStation.n = 3;
      leftStation.cutIndex = 0;
      leftStation.pieceIndex = 1;
      rightStation.n = 6;
      rightStation.cutIndex = 2;
      rightStation.pieceIndex = 4;
      selLeftN.value = '3';
      selRightN.value = '6';
      leftStation.resetWater();
      rightStation.resetWater();
      sliderPour.value = '0';
      tiltDegLabel.textContent = '0°';
      renderCutPillsFor(leftStation, leftCutPills, leftTitleTag, '左盒');
      renderCutPillsFor(rightStation, rightCutPills, rightTitleTag, '右盒');
      setStory(
        '不同分數倒水比大小',
        '左盒選 1/3、右盒選 1/6（可換任意 1/2～1/10）！按「🫗 自動傾斜倒水」或拖曳滑桿親手倒水比水位！'
      );
    }
  }

  // --- Controls ---
  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.addEventListener('click', () => setAppMode(b.dataset.mode));
  });

  document.getElementById('btn-cam-reset').addEventListener('click', () => resetCamera(false));

  btnSound.addEventListener('click', () => {
    const next = !soundFX.enabled;
    soundFX.setEnabled(next);
    btnSound.classList.toggle('active', next);
    btnSound.textContent = next ? '🔊 音效' : '🔇 靜音';
  });

  // --- Collapsible Non-Overlapping Caption Bar ---
  const btnCaptionToggle = document.getElementById('btn-caption-toggle');
  const btnCaptionClose = document.getElementById('btn-caption-close');
  function syncCanvasSize() {
    const w = canvasHost.clientWidth;
    const h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  function setCaptionVisible(visible) {
    storyBanner.classList.toggle('is-collapsed', !visible);
    if (btnCaptionToggle) {
      btnCaptionToggle.classList.toggle('active', visible);
      btnCaptionToggle.textContent = visible ? '💬 講解' : '💬 顯示講解';
    }
    requestAnimationFrame(syncCanvasSize);
  }
  if (btnCaptionToggle) {
    btnCaptionToggle.addEventListener('click', () => {
      setCaptionVisible(storyBanner.classList.contains('is-collapsed'));
    });
  }
  if (btnCaptionClose) {
    btnCaptionClose.addEventListener('click', () => setCaptionVisible(false));
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(syncCanvasSize).observe(canvasHost);
  }

  btnPullFill.addEventListener('click', () => {
    clearAutoTimers();
    hideVerdict();
    sliderPour.value = '0';
    tiltDegLabel.textContent = '0°';
    leftStation.pullAndFill();
    rightStation.pullAndFill();
    setStory(
      '💧 取出裝滿水了！',
      '兩塊不同形狀的立體積木都裝滿藍色的水了！現在可以拖曳「✋ 自己傾斜倒水」滑桿，親手把水倒進 3D 量杯！',
      'warn'
    );
  });

  btnAutoPour.addEventListener('click', () => {
    clearAutoTimers();
    hideVerdict();
    btnAutoPour.disabled = true;

    const beginTilt = () => {
      setStory('🫗 傾斜倒水中…', '水順著重力從立體積木裡倒進兩個一模一樣的透明玻璃量杯！');
      let deg = 0;
      const stepTilt = () => {
        deg = Math.min(110, deg + 5);
        sliderPour.value = String(deg);
        tiltDegLabel.textContent = `${deg}°`;
        leftStation.targetTiltDeg = deg;
        rightStation.targetTiltDeg = deg;
        if (deg < 110) {
          autoPourTimers.push(setTimeout(stepTilt, 38));
        } else {
          // Hold tilted until fully drained, then return upright!
          autoPourTimers.push(
            setTimeout(() => {
              leftStation.targetTiltDeg = 0;
              rightStation.targetTiltDeg = 0;
              sliderPour.value = '0';
              tiltDegLabel.textContent = '0°';
              btnAutoPour.disabled = false;
            }, 1350)
          );
        }
      };
      stepTilt();
    };

    if (!leftStation.extracted || leftStation.pieceFillRatio < 0.8) {
      leftStation.pullAndFill();
      rightStation.pullAndFill();
      setStory('💧 取出裝滿水！', '先把左右兩塊不同形狀的立體積木拉出來裝滿水…');
      autoPourTimers.push(setTimeout(beginTilt, 1050));
    } else {
      beginTilt();
    }
  });

  // Manual 3D Pour Slider so kids can physically tilt & pour water themselves!
  sliderPour.addEventListener('input', () => {
    clearAutoTimers();
    const deg = Number(sliderPour.value);
    tiltDegLabel.textContent = `${deg}°`;
    if (!leftStation.extracted && deg > 0) {
      leftStation.pullAndFill();
      rightStation.pullAndFill();
      leftStation.pieceFillRatio = 1.0;
      rightStation.pieceFillRatio = 1.0;
      leftStation.fillingPiece = false;
      rightStation.fillingPiece = false;
    }
    leftStation.targetTiltDeg = deg;
    rightStation.targetTiltDeg = deg;
  });

  btnShake.addEventListener('click', () => {
    leftStation.triggerBeakerShake();
    rightStation.triggerBeakerShake();
  });

  btnReset.addEventListener('click', () => {
    clearAutoTimers();
    hideVerdict();
    sliderPour.value = '0';
    tiltDegLabel.textContent = '0°';
    leftStation.resetWater();
    rightStation.resetWater();
    setStory('重新開始', '已清空量杯！可以點 3D 盒子換選任一塊，或換成別的分數與切法重新倒水實驗！');
  });

  // --- 3D Raycasting: Click Directly on ANY Piece inside either 3D Rectangular Box! ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  function getHitTargets() {
    return [...leftStation.pieceHitMeshes, ...rightStation.pieceHitMeshes];
  }

  function setPointer(e) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getHitTargets(), false);
    canvasHost.classList.toggle('pointer-hover', hits.length > 0);
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getHitTargets(), false);
    if (hits.length > 0) {
      clearAutoTimers();
      hideVerdict();
      const { station, pieceIndex } = hits[0].object.userData;
      station.pieceIndex = pieceIndex;
      station.resetWater();
      sliderPour.value = '0';
      tiltDegLabel.textContent = '0°';
      soundFX.playPop(pieceIndex);
      setStory(
        '換拿這 1 塊試試！',
        `你選了第 ${pieceIndex + 1} 塊（1/${station.n}）！點「🫗 自動傾斜倒水」或拖曳滑桿看看水量是不是一樣！`
      );
    }
  });

  // --- Resize ---
  window.addEventListener('resize', () => {
    const w = canvasHost.clientWidth;
    const h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  // --- Main Render & Physics Loop ---
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.06, clock.getDelta());
    const elapsed = clock.elapsedTime;

    if (camAnim) {
      camAnim.t += dt / camAnim.dur;
      const p = Math.min(1, camAnim.t);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
      if (p >= 1) camAnim = null;
    }
    controls.update();

    const aL = leftStation.update(dt, elapsed);
    const aR = rightStation.update(dt, elapsed);
    soundFX.setFlowIntensity(Math.max(aL, aR));
    checkAndShowVerdict();

    renderer.render(scene, camera);
  }

  initSelectors();
  setAppMode('same');
  animate();
})(window);
