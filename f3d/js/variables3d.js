// Lesson 3: 3D Fraction Variables Laboratory
// Explores Whole-Tank Size (0.5x / 1x / 1.5x / 2x), Tank Shape (Standard / Wide / Tall, equal volume at same scale),
// Equal-Area Cuts (1/2 ~ 1/12 matching 3rd-grade textbook Unit 9), and Multi-Piece Selection (k/n, contiguous or scattered!)
// Pours exact 3D volume into TWO IDENTICAL standard measuring beakers so kids feel true fraction magnitude!
(function (global) {
  'use strict';

  const THREE = global.THREE;
  const soundFX = new global.SoundFX();

  // =========================================================================
  // PHYSICAL CONSTANTS (Exact 3D Volume Conservation)
  // =========================================================================
  // Standard 1x tank dimensions: area = 2.4 * 1.5 = 3.60, constant depth = 0.78
  const BASE_W = 2.4;
  const BASE_H = 1.5;
  const BASE_AREA = BASE_W * BASE_H; // 3.60 (represents "1 standard whole")
  const BOX_D = 0.78;
  const HALF_D = BOX_D / 2;
  const WATER_D = BOX_D - 0.11;
  const HALF_WD = WATER_D / 2;

  // Two IDENTICAL standard cylindrical measuring beakers (the fair referee!)
  // Max capacity shown cleanly = 2.0 standard tanks (so even a full 2x tank fits inside!)
  const BEAKER_R = 1.04;
  const BEAKER_H = 2.35;
  const BEAKER_Y = -2.85;
  const MAX_BEAKER_VOL = 2.0; // in standard-tank units
  const MAX_BEAKER_WATER_H = BEAKER_H * 0.88;

  const BOX_Y = 1.98;
  const LEFT_X = -3.45;
  const RIGHT_X = 3.45;

  const SIZE_OPTIONS = [
    { scale: 0.5, label: '0.5×', desc: '半大水箱' },
    { scale: 1.0, label: '1×', desc: '標準水箱' },
    { scale: 1.5, label: '1.5×', desc: '中大水箱' },
    { scale: 2.0, label: '2×', desc: '2倍大水箱' },
  ];

  const SHAPE_OPTIONS = [
    { id: 'std', label: '標準', ratio: 1.6 },
    { id: 'wide', label: '扁長', ratio: 2.45 },
    { id: 'tall', label: '高瘦', ratio: 0.78 },
  ];

  const DENOM_OPTIONS = [2, 3, 4, 5, 6, 8, 9, 10, 12];

  // =========================================================================
  // 2D EXACT POLYGON GEOMETRY HELPERS (CCW in tank-local coordinates)
  // =========================================================================
  function rectPoly(x0, y0, w, h) {
    return [
      { x: x0, y: y0 },
      { x: x0 + w, y: y0 },
      { x: x0 + w, y: y0 + h },
      { x: x0, y: y0 + h },
    ];
  }

  function ensureCCW(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      s += p.x * q.y - q.x * p.y;
    }
    return s < 0 ? [...pts].reverse() : pts;
  }

  function polygonArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return Math.abs(a) * 0.5;
  }

  function polygonCentroid(pts) {
    let cx = 0, cy = 0, a2 = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const cr = p.x * q.y - q.x * p.y;
      a2 += cr;
      cx += (p.x + q.x) * cr;
      cy += (p.y + q.y) * cr;
    }
    if (Math.abs(a2) < 1e-6) return { x: 0, y: 0 };
    return { x: cx / (3 * a2), y: cy / (3 * a2) };
  }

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

  // Dynamic Equal-Area Cut Generators parameterized by (W, H)
  function makeVertStrips(W, H, n) {
    const out = [];
    const pw = W / n;
    for (let i = 0; i < n; i++) out.push(rectPoly(-W / 2 + i * pw, -H / 2, pw, H));
    return out;
  }

  function makeHorizStrips(W, H, n) {
    const out = [];
    const ph = H / n;
    for (let i = 0; i < n; i++) out.push(rectPoly(-W / 2, H / 2 - (i + 1) * ph, W, ph));
    return out;
  }

  function makeGrid(W, H, cols, rows) {
    const out = [];
    const pw = W / cols;
    const ph = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out.push(rectPoly(-W / 2 + c * pw, H / 2 - (r + 1) * ph, pw, ph));
      }
    }
    return out;
  }

  function getCutOptions(n) {
    switch (n) {
      case 2:
        return [
          { id: 'v', name: '直切 2 份', pieces: (W, H) => makeVertStrips(W, H, 2) },
          { id: 'h', name: '橫切 2 份', pieces: (W, H) => makeHorizStrips(W, H, 2) },
          {
            id: 'diag', name: '斜對角切',
            pieces: (W, H) => [
              ensureCCW([{ x: -W / 2, y: -H / 2 }, { x: W / 2, y: H / 2 }, { x: -W / 2, y: H / 2 }]),
              ensureCCW([{ x: -W / 2, y: -H / 2 }, { x: W / 2, y: -H / 2 }, { x: W / 2, y: H / 2 }]),
            ],
          },
        ];
      case 3:
        return [
          { id: 'v', name: '直切 3 份', pieces: (W, H) => makeVertStrips(W, H, 3) },
          { id: 'h', name: '橫切 3 份', pieces: (W, H) => makeHorizStrips(W, H, 3) },
          {
            id: 'tcut', name: '特別 T 字切',
            pieces: (W, H) => [
              rectPoly(-W / 2, -H / 2, W / 3, H),
              rectPoly(-W / 2 + W / 3, 0, (2 * W) / 3, H / 2),
              rectPoly(-W / 2 + W / 3, -H / 2, (2 * W) / 3, H / 2),
            ],
          },
        ];
      case 4:
        return [
          { id: 'v', name: '直切 4 份', pieces: (W, H) => makeVertStrips(W, H, 4) },
          { id: 'h', name: '橫切 4 份', pieces: (W, H) => makeHorizStrips(W, H, 4) },
          { id: 'g22', name: '田字 2×2', pieces: (W, H) => makeGrid(W, H, 2, 2) },
          {
            id: 'xdiag', name: '叉叉斜切',
            pieces: (W, H) => [
              ensureCCW([{ x: -W / 2, y: H / 2 }, { x: 0, y: 0 }, { x: W / 2, y: H / 2 }]),
              ensureCCW([{ x: W / 2, y: H / 2 }, { x: 0, y: 0 }, { x: W / 2, y: -H / 2 }]),
              ensureCCW([{ x: W / 2, y: -H / 2 }, { x: 0, y: 0 }, { x: -W / 2, y: -H / 2 }]),
              ensureCCW([{ x: -W / 2, y: -H / 2 }, { x: 0, y: 0 }, { x: -W / 2, y: H / 2 }]),
            ],
          },
        ];
      case 5:
        return [
          { id: 'v', name: '直切 5 份', pieces: (W, H) => makeVertStrips(W, H, 5) },
          { id: 'h', name: '橫切 5 份', pieces: (W, H) => makeHorizStrips(W, H, 5) },
          {
            id: 'mix5', name: '特別混切',
            pieces: (W, H) => {
              const L = -W / 2, B = -H / 2;
              const x0 = L + W / 5, rw = (2 * W) / 5, rh = H / 2;
              return [
                rectPoly(L, B, W / 5, H),
                rectPoly(x0, 0, rw, rh),
                rectPoly(x0 + rw, 0, rw, rh),
                rectPoly(x0, B, rw, rh),
                rectPoly(x0 + rw, B, rw, rh),
              ];
            },
          },
        ];
      case 6:
        return [
          { id: 'g32', name: '3×2 格子', pieces: (W, H) => makeGrid(W, H, 3, 2) },
          { id: 'v', name: '直切 6 份', pieces: (W, H) => makeVertStrips(W, H, 6) },
          { id: 'h', name: '橫切 6 份', pieces: (W, H) => makeHorizStrips(W, H, 6) },
        ];
      case 8:
        return [
          { id: 'g42', name: '4×2 格子', pieces: (W, H) => makeGrid(W, H, 4, 2) },
          { id: 'v', name: '直切 8 份', pieces: (W, H) => makeVertStrips(W, H, 8) },
          { id: 'h', name: '橫切 8 份', pieces: (W, H) => makeHorizStrips(W, H, 8) },
        ];
      case 9:
        return [
          { id: 'g33', name: '九宮格 3×3', pieces: (W, H) => makeGrid(W, H, 3, 3) },
          { id: 'v', name: '直切 9 份', pieces: (W, H) => makeVertStrips(W, H, 9) },
        ];
      case 10:
        return [
          { id: 'g52', name: '5×2 格子', pieces: (W, H) => makeGrid(W, H, 5, 2) },
          { id: 'v', name: '直切 10 份', pieces: (W, H) => makeVertStrips(W, H, 10) },
          { id: 'h', name: '橫切 10 份', pieces: (W, H) => makeHorizStrips(W, H, 10) },
        ];
      case 12:
        return [
          { id: 'g43', name: '4×3 格子', pieces: (W, H) => makeGrid(W, H, 4, 3) },
          { id: 'g62', name: '6×2 格子', pieces: (W, H) => makeGrid(W, H, 6, 2) },
          { id: 'v', name: '直切 12 份', pieces: (W, H) => makeVertStrips(W, H, 12) },
        ];
      default:
        return [
          { id: 'v', name: `直切 ${n} 份`, pieces: (W, H) => makeVertStrips(W, H, n) },
        ];
    }
  }

  // =========================================================================
  // 3D EXTRUDED PRISM & WIREFRAME BUILDERS
  // =========================================================================
  function buildCleanPrismGeometry(pts, halfDepth) {
    const m = pts.length;
    if (m < 3) return new THREE.BufferGeometry();
    let cx = 0, cy = 0;
    for (let i = 0; i < m; i++) { cx += pts[i].x; cy += pts[i].y; }
    cx /= m; cy /= m;

    const pos = [];
    const norm = [];
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      pos.push(cx, cy, halfDepth, p0.x, p0.y, halfDepth, p1.x, p1.y, halfDepth);
      norm.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    }
    for (let i = 0; i < m; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % m];
      pos.push(cx, cy, -halfDepth, p1.x, p1.y, -halfDepth, p0.x, p0.y, -halfDepth);
      norm.push(0, 0, -1, 0, 0, -1, 0, 0, -1);
    }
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
      segs.push(p0.x, p0.y, halfDepth, p1.x, p1.y, halfDepth);
      segs.push(p0.x, p0.y, -halfDepth, p1.x, p1.y, -halfDepth);
      segs.push(p0.x, p0.y, -halfDepth, p0.x, p0.y, halfDepth);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: lineOpacity })
    );
  }

  function buildDashedRectOutline(w, h, zPos, colorHex) {
    const pts = [
      new THREE.Vector3(-w / 2, -h / 2, zPos),
      new THREE.Vector3(w / 2, -h / 2, zPos),
      new THREE.Vector3(w / 2, h / 2, zPos),
      new THREE.Vector3(-w / 2, h / 2, zPos),
      new THREE.Vector3(-w / 2, -h / 2, zPos),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(
      geo,
      new THREE.LineDashedMaterial({
        color: colorHex,
        dashSize: 0.14,
        gapSize: 0.1,
        transparent: true,
        opacity: 0.65,
      })
    );
    line.computeLineDistances();
    return line;
  }

  // =========================================================================
  // VARIABLE-TANK 3D POUR STATION (Supports sizeScale, shape, cut & multi-piece k/n!)
  // =========================================================================
  class VariableTankStation {
    constructor(sideKey, xPos) {
      this.sideKey = sideKey;
      this.xPos = xPos;
      this.tiltSign = sideKey === 'left' ? -1 : 1;

      // Independent Variables
      this.sizeScale = sideKey === 'left' ? 1.0 : 2.0; // whole capacity multiplier
      this.shapeId = 'std';                            // 'std' | 'wide' | 'tall'
      this.n = 3;                                      // denominator (equal parts)
      this.cutIndex = 0;
      this.selectedIndices = new Set([0]);             // multi-piece selection (k pieces!)

      // Computed dimensions
      this.boxW = BASE_W;
      this.boxH = BASE_H;

      // Extraction & Tilt Physics
      this.extracted = false;
      this.extractProgress = 0;
      this.targetTiltDeg = 0;
      this.tiltDeg = 0;
      this.prevTiltDeg = 0;
      this.sloshAngle = 0;
      this.sloshVel = 0;

      // Water Volumes (in standard-tank units! e.g. 2x tank * 1/3 = 0.6667)
      this.pieceFillRatio = 0; // 0..1 across all extracted pieces
      this.beakerVolume = 0;   // 0..MAX_BEAKER_VOL
      this.fillingPiece = false;

      // Beaker Slosh
      this.beakerShakeTime = 0;
      this.beakerShakeDur = 0;
      this.beakerSlosh = 0;
      this.beakerSloshVel = 0;

      this.root = new THREE.Group();
      this.root.position.set(xPos, 0, 0);

      // 1. Upper 3D Tank Group
      this.boxGroup = new THREE.Group();
      this.boxGroup.position.set(0, BOX_Y, 0);
      this.root.add(this.boxGroup);
      this.pieceHitMeshes = [];

      // 1b. Optional 1x Standard Reference Dashed Frame (so kids visually feel 0.5x vs 1x vs 2x!)
      this.refFrameGroup = new THREE.Group();
      this.refFrameGroup.position.set(0, BOX_Y, 0);
      this.refFrameGroup.add(buildDashedRectOutline(BASE_W, BASE_H, HALF_D + 0.04, 0x64748b));
      this.root.add(this.refFrameGroup);

      // 2. Extracted Multi-Piece Group (all selected pieces slide forward together & tilt to pour!)
      this.pieceGroup = new THREE.Group();
      this.pieceGroup.position.set(0, BOX_Y, 0);
      this.root.add(this.pieceGroup);
      this.extractedPieces = []; // array of { polyLocal, waterInset, maxArea, waterMesh, meniscusMesh }
      this.groupCentroid = { x: 0, y: 0 };
      this.groupRadius = 0.8;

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
      this.pieceMeniscusMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      });

      this.pieceShellGroup = new THREE.Group();
      this.pieceGroup.add(this.pieceShellGroup);
      this.pieceWaterGroup = new THREE.Group();
      this.pieceGroup.add(this.pieceWaterGroup);

      // 3. Parabolic Waterfall Stream + Droplets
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

    get numerator() {
      return Math.max(1, this.selectedIndices.size);
    }

    get targetTotalVolume() {
      // Exact volume in standard-tank units: sizeScale * (k / n)
      return this.sizeScale * (this.numerator / this.n);
    }

    getTankDimensions() {
      const shape = SHAPE_OPTIONS.find((s) => s.id === this.shapeId) || SHAPE_OPTIONS[0];
      const area = BASE_AREA * this.sizeScale;
      const w = Math.sqrt(area * shape.ratio);
      const h = area / w;
      return { w, h };
    }

    setNumeratorCount(k) {
      const clamped = Math.max(1, Math.min(this.n, k));
      // Keep existing selections if possible, otherwise fill from index 0
      const arr = Array.from(this.selectedIndices).filter((i) => i < this.n).sort((a, b) => a - b);
      while (arr.length > clamped) arr.pop();
      for (let i = 0; i < this.n && arr.length < clamped; i++) {
        if (!arr.includes(i)) arr.push(i);
      }
      this.selectedIndices = new Set(arr);
    }

    togglePieceSelection(idx) {
      if (this.selectedIndices.has(idx)) {
        if (this.selectedIndices.size > 1) {
          this.selectedIndices.delete(idx);
        }
      } else {
        this.selectedIndices.add(idx);
      }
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

      // Soft shadow under beaker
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

      // Beaker base
      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(BEAKER_R, BEAKER_R, 0.08, 48),
        new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.25, metalness: 0.05 })
      );
      floor.position.y = 0.04;
      this.beakerGroup.add(floor);

      // Transparent glass cylinder wall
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

      // Top & bottom rings
      const rimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.2 });
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(BEAKER_R, 0.04, 12, 48), rimMat);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = 0.08 + BEAKER_H;
      this.beakerGroup.add(topRim);

      const botRim = new THREE.Mesh(new THREE.TorusGeometry(BEAKER_R, 0.035, 10, 48), rimMat);
      botRim.rotation.x = Math.PI / 2;
      botRim.position.y = 0.06;
      this.beakerGroup.add(botRim);

      // Graduation tick rings (every 0.25 standard tank; bolder at 1.0 standard tank!)
      for (let i = 1; i <= 8; i++) {
        const vol = i * 0.25;
        const y = 0.08 + (vol / MAX_BEAKER_VOL) * MAX_BEAKER_WATER_H;
        const isWhole = i === 4 || i === 8;
        const tickMat = new THREE.MeshBasicMaterial({
          color: isWhole ? 0x334155 : 0x64748b,
          transparent: true,
          opacity: isWhole ? 0.65 : 0.34,
        });
        const tick = new THREE.Mesh(
          new THREE.TorusGeometry(BEAKER_R + 0.008, isWhole ? 0.015 : 0.009, 6, 48, Math.PI * (isWhole ? 0.6 : 0.38)),
          tickMat
        );
        tick.rotation.x = Math.PI / 2;
        tick.rotation.z = Math.PI * (isWhole ? 0.2 : 0.31);
        tick.position.y = y;
        this.beakerGroup.add(tick);
      }

      // Cylindrical beaker water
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

      this.beakerSurfaceDisc = new THREE.Mesh(
        new THREE.CircleGeometry(BEAKER_R - 0.06, 44),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      this.beakerSurfaceDisc.rotation.x = -Math.PI / 2;
      this.beakerSurfaceDisc.visible = false;
      this.beakerSurfaceDisc.renderOrder = 4;
      this.beakerWaterGroup.add(this.beakerSurfaceDisc);

      // Glowing waterline ring
      this.levelRing = new THREE.Mesh(
        new THREE.TorusGeometry(BEAKER_R + 0.04, 0.028, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0x059669 })
      );
      this.levelRing.rotation.x = Math.PI / 2;
      this.levelRing.visible = false;
      this.beakerGroup.add(this.levelRing);
    }

    getBeakerWaterHeight() {
      return Math.min(BEAKER_H - 0.12, (this.beakerVolume / MAX_BEAKER_VOL) * MAX_BEAKER_WATER_H);
    }

    getBeakerWaterWorldY() {
      return BEAKER_Y + 0.08 + this.getBeakerWaterHeight();
    }

    rebuildGeometry() {
      // Clear upper box
      while (this.boxGroup.children.length > 0) {
        const ch = this.boxGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
      }
      this.pieceHitMeshes = [];

      // Clear extracted shell & water pieces
      while (this.pieceShellGroup.children.length > 0) {
        const ch = this.pieceShellGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
      }
      while (this.pieceWaterGroup.children.length > 0) {
        const ch = this.pieceWaterGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
      }
      this.extractedPieces = [];

      const { w, h } = this.getTankDimensions();
      this.boxW = w;
      this.boxH = h;

      const cuts = getCutOptions(this.n);
      if (this.cutIndex >= cuts.length) this.cutIndex = 0;
      const cutDef = cuts[this.cutIndex];
      const polys = cutDef.pieces(w, h);

      // Sanitize selectedIndices
      const valid = Array.from(this.selectedIndices).filter((i) => i >= 0 && i < polys.length);
      if (valid.length === 0) valid.push(0);
      this.selectedIndices = new Set(valid);

      // Outer 3D acrylic frame
      const outerRect = rectPoly(-w / 2, -h / 2, w, h);
      this.boxGroup.add(buildWireOutline(outerRect, HALF_D, 0x1e293b, 1.0));

      // Subtle tinted back glass plate
      const backTint = this.sideKey === 'left' ? 0xfef9c3 : 0xdcfce7;
      const backPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          color: backTint,
          roughness: 0.45,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
        })
      );
      backPlate.position.z = -HALF_D;
      this.boxGroup.add(backPlate);

      const selOutlineColor = this.sideKey === 'left' ? 0xd97706 : 0x059669;
      const selFillColor = this.sideKey === 'left' ? 0xfde047 : 0x86efac;

      // Build each chamber inside the upper box
      polys.forEach((pts, idx) => {
        const isSel = this.selectedIndices.has(idx);
        this.boxGroup.add(buildWireOutline(pts, HALF_D - 0.01, isSel ? selOutlineColor : 0x475569, isSel ? 1.0 : 0.6));

        const fillMat = new THREE.MeshPhysicalMaterial({
          color: isSel ? selFillColor : 0xffffff,
          roughness: 0.25,
          transparent: true,
          opacity: isSel ? (this.extracted ? 0.08 : 0.46) : 0.13,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const fillGeo = buildCleanPrismGeometry(insetPoly(pts, 0.02), HALF_D - 0.025);
        const fillMesh = new THREE.Mesh(fillGeo, fillMat);
        fillMesh.userData = { kind: 'piece', station: this, pieceIndex: idx };
        fillMesh.renderOrder = 1;
        this.boxGroup.add(fillMesh);
        this.pieceHitMeshes.push(fillMesh);
      });

      // Compute combined centroid of all selected pieces (for smooth extraction & tilting!)
      const selIndicesSorted = Array.from(this.selectedIndices).sort((a, b) => a - b);
      let gcx = 0, gcy = 0;
      selIndicesSorted.forEach((idx) => {
        const c = polygonCentroid(polys[idx]);
        gcx += c.x;
        gcy += c.y;
      });
      gcx /= selIndicesSorted.length;
      gcy /= selIndicesSorted.length;
      this.groupCentroid = { x: gcx, y: gcy };

      let maxR = 0.5;
      selIndicesSorted.forEach((idx) => {
        const poly = polys[idx];
        const polyLocal = poly.map((p) => ({ x: p.x - gcx, y: p.y - gcy }));
        polyLocal.forEach((p) => { maxR = Math.max(maxR, Math.hypot(p.x, p.y)); });
        const waterInset = insetPoly(polyLocal, 0.028);
        const maxArea = polygonArea(waterInset);

        // Glass shell for this extracted piece
        const glassMesh = new THREE.Mesh(
          buildCleanPrismGeometry(polyLocal, HALF_D),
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
        this.pieceShellGroup.add(buildWireOutline(polyLocal, HALF_D + 0.004, selOutlineColor, 1.0));

        // Dynamic water & meniscus mesh for this extracted piece
        const waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.pieceWaterMat);
        waterMesh.visible = false;
        waterMesh.renderOrder = 3;
        this.pieceWaterGroup.add(waterMesh);

        const meniscusMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.pieceMeniscusMat);
        meniscusMesh.visible = false;
        meniscusMesh.renderOrder = 4;
        this.pieceWaterGroup.add(meniscusMesh);

        this.extractedPieces.push({
          polyLocal,
          waterInset,
          maxArea,
          waterMesh,
          meniscusMesh,
        });
      });

      this.groupRadius = maxR;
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

    _updatePieceWaterMeshes(rotZ) {
      const visRot = rotZ + this.sloshAngle;
      const ux = Math.sin(visRot);
      const uy = Math.cos(visRot);

      for (let k = 0; k < this.extractedPieces.length; k++) {
        const ep = this.extractedPieces[k];
        if (this.pieceFillRatio <= 0.004 || !ep.waterInset.length) {
          ep.waterMesh.visible = false;
          ep.meniscusMesh.visible = false;
          continue;
        }

        const poly = ep.waterInset;
        let minH = Infinity, maxH = -Infinity;
        for (let i = 0; i < poly.length; i++) {
          const d = poly[i].x * ux + poly[i].y * uy;
          if (d < minH) minH = d;
          if (d > maxH) maxH = d;
        }

        const targetArea = ep.maxArea * Math.min(1, this.pieceFillRatio);
        let clipped;
        let surfH = maxH;
        if (this.pieceFillRatio >= 0.992) {
          clipped = poly;
        } else {
          let lo = minH, hi = maxH;
          for (let iter = 0; iter < 11; iter++) {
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
          ep.waterMesh.visible = false;
          ep.meniscusMesh.visible = false;
          continue;
        }

        ep.waterMesh.visible = true;
        const newGeo = buildCleanPrismGeometry(clipped, HALF_WD);
        if (ep.waterMesh.geometry) ep.waterMesh.geometry.dispose();
        ep.waterMesh.geometry = newGeo;

        const surfPts = [];
        for (let i = 0; i < clipped.length; i++) {
          const p0 = clipped[i];
          const p1 = clipped[(i + 1) % clipped.length];
          if (
            this.pieceFillRatio < 0.99 &&
            Math.abs(p0.x * ux + p0.y * uy - surfH) < 0.022 &&
            Math.abs(p1.x * ux + p1.y * uy - surfH) < 0.022
          ) {
            surfPts.push([p0, p1]);
          }
        }
        if (surfPts.length > 0) {
          ep.meniscusMesh.visible = true;
          const mPos = [];
          surfPts.forEach(([p0, p1]) => {
            mPos.push(
              p0.x, p0.y, HALF_WD + 0.01, p0.x, p0.y, -HALF_WD - 0.01, p1.x, p1.y, HALF_WD + 0.01,
              p1.x, p1.y, HALF_WD + 0.01, p0.x, p0.y, -HALF_WD - 0.01, p1.x, p1.y, -HALF_WD - 0.01
            );
          });
          const mGeo = new THREE.BufferGeometry();
          mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
          if (ep.meniscusMesh.geometry) ep.meniscusMesh.geometry.dispose();
          ep.meniscusMesh.geometry = mGeo;
        } else {
          ep.meniscusMesh.visible = false;
        }
      }
    }

    _getPourLipPosition(rotZ) {
      const cosR = Math.cos(rotZ);
      const sinR = Math.sin(rotZ);
      let bestX = 0, bestY = Infinity;
      const px = this.pieceGroup.position.x;
      const py = this.pieceGroup.position.y;
      const pz = this.pieceGroup.position.z;
      this.extractedPieces.forEach((ep) => {
        ep.polyLocal.forEach((p) => {
          const wx = px + p.x * cosR - p.y * sinR;
          const wy = py + p.x * sinR + p.y * cosR;
          if (wy < bestY) {
            bestY = wy;
            bestX = wx;
          }
        });
      });
      return new THREE.Vector3(bestX, bestY, pz);
    }

    update(dt, elapsed) {
      const safeDt = Math.min(0.06, Math.max(0.001, dt));

      // 1. Animate extraction from tank -> hovering safely above the beaker
      const targetExt = this.extracted ? 1 : 0;
      this.extractProgress += (targetExt - this.extractProgress) * (1 - Math.exp(-7.5 * safeDt));
      const ep = this.extractProgress;

      const startX = this.groupCentroid.x;
      const startY = BOX_Y + this.groupCentroid.y;
      const startZ = 0;

      // Shrink extracted visual slightly ONLY if gigantic (e.g. full 2x tank) so it never clips into beaker rim,
      // while keeping clear relative visual proportion! Wait: keep scale 1.0 and lift hoverY cleanly!
      const hoverX = this.tiltSign < 0 ? -0.35 : 0.35;
      const minClearY = BEAKER_Y + BEAKER_H + Math.min(1.65, this.groupRadius * 0.88) + 0.32;
      const hoverY = Math.max(minClearY, Math.min(BOX_Y - 0.1, minClearY));
      const hoverZ = 1.05;

      this.pieceGroup.visible = ep > 0.02 || this.pieceFillRatio > 0.01;
      this.pieceGroup.position.set(
        startX + (hoverX - startX) * ep,
        startY + (hoverY - startY) * ep,
        startZ + (hoverZ - startZ) * ep
      );

      // 2. Tilt & slosh
      this.tiltDeg += (this.targetTiltDeg - this.tiltDeg) * (1 - Math.exp(-8.5 * safeDt));
      const rotZ = THREE.MathUtils.degToRad(this.tiltDeg) * this.tiltSign;
      this.pieceGroup.rotation.z = rotZ;

      const angVel = ((this.tiltDeg - this.prevTiltDeg) * 0.02) / safeDt;
      this.prevTiltDeg = this.tiltDeg;
      this.sloshVel += (-26 * this.sloshAngle - 3.8 * this.sloshVel - angVel * 0.4) * safeDt;
      this.sloshAngle = Math.max(-0.3, Math.min(0.3, this.sloshAngle + this.sloshVel * safeDt));

      // 3. Filling animation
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

      // 4. Gravity pouring into standard beaker
      const totalVol = this.targetTotalVolume;
      let pouringNow = false;
      if (this.extracted && ep > 0.72 && this.tiltDeg > 28 && this.pieceFillRatio > 0.002) {
        const maxHoldRatio = Math.max(0, 1 - (this.tiltDeg - 28) / 74);
        if (this.pieceFillRatio > maxHoldRatio) {
          pouringNow = true;
          const excess = this.pieceFillRatio - maxHoldRatio;
          const drainRate = Math.max(0.65, excess * 2.4);
          let dRatio = Math.min(excess, drainRate * safeDt);
          if (this.pieceFillRatio - dRatio < 0.015 && this.tiltDeg >= 95) {
            dRatio = this.pieceFillRatio;
          }
          this.pieceFillRatio -= dRatio;
          this.beakerVolume = Math.min(totalVol, this.beakerVolume + dRatio * totalVol);
          this.beakerSloshVel += Math.sin(elapsed * 18) * 1.4 * safeDt;
          flowAudio = Math.max(flowAudio, 0.85);
        }
      }

      // 5. 3D Parabolic Waterfall Stream
      if (pouringNow) {
        const lip = this._getPourLipPosition(rotZ);
        const targetY = BEAKER_Y + 0.08 + this.getBeakerWaterHeight();
        const endPt = new THREE.Vector3(0, targetY, 0);
        const ctrlPt = new THREE.Vector3(
          lip.x * 0.42,
          Math.max(targetY + 0.35, lip.y - 0.25),
          lip.z * 0.5
        );
        const curve = new THREE.QuadraticBezierCurve3(lip, ctrlPt, endPt);
        const tubeRadius = Math.min(0.11, 0.055 + totalVol * 0.032) + 0.01 * Math.sin(elapsed * 26);
        const tubeGeo = new THREE.TubeGeometry(curve, 16, tubeRadius, 10, false);
        if (this.streamMesh.geometry) this.streamMesh.geometry.dispose();
        this.streamMesh.geometry = tubeGeo;
        this.streamMesh.visible = true;

        if (Math.random() < 0.65) {
          const ang = Math.random() * Math.PI * 2;
          this._spawnDrop(
            Math.cos(ang) * 0.15,
            targetY + 0.04,
            Math.sin(ang) * 0.15,
            Math.cos(ang) * (0.5 + Math.random() * 0.7),
            0.9 + Math.random() * 0.8,
            Math.sin(ang) * (0.5 + Math.random() * 0.7)
          );
        }
      } else {
        this.streamMesh.visible = false;
      }

      // 6. Update water meshes inside all extracted pieces
      this._updatePieceWaterMeshes(rotZ);

      // 7. Update beaker shake & water height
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

      // 8. Droplets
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
  // CLASSROOM INSPIRATION PRESETS (Aligned with 3rd-Grade Unit 9 + Whole Scaling!)
  // =========================================================================
  const PRESETS = [
    {
      id: 'same-frac-diff-whole',
      label: '① 都是1/3，箱不同大',
      pill: '整體大小變量',
      story: '左邊是 1× 標準水箱的 1/3，右邊是 2× 大水箱的 1/3！都叫「1/3」，倒進相同量杯後水位會一樣嗎？',
      left: { sizeScale: 1.0, shapeId: 'std', n: 3, cutIndex: 0, selected: [0] },
      right: { sizeScale: 2.0, shapeId: 'std', n: 3, cutIndex: 0, selected: [0] },
    },
    {
      id: 'quarter-beats-third',
      label: '② 1/4竟比1/3多？',
      pill: '反直覺大挑戰',
      story: '平常 1/3 比 1/4 大，但如果右邊水箱足足是左邊的 2 倍大，2× 水箱的 1/4 跟 1× 水箱的 1/3 誰的水比較多？',
      left: { sizeScale: 1.0, shapeId: 'std', n: 3, cutIndex: 0, selected: [1] },
      right: { sizeScale: 2.0, shapeId: 'std', n: 4, cutIndex: 2, selected: [0] },
    },
    {
      id: 'surprise-equal',
      label: '③ 大箱1/4＝小箱1/2',
      pill: '跨整體等量',
      story: '水箱大小不同（1× vs 2×），分數也不同（1/2 vs 1/4），倒出來竟然會一樣多嗎？倒進量杯揭曉！',
      left: { sizeScale: 1.0, shapeId: 'std', n: 2, cutIndex: 0, selected: [0] },
      right: { sizeScale: 2.0, shapeId: 'std', n: 4, cutIndex: 2, selected: [0] },
    },
    {
      id: 'shape-same-vol',
      label: '④ 扁長vs高瘦(同容量)',
      pill: '形狀變量',
      story: '左邊扁長、右邊高瘦，但兩個水箱總容量都是 1×（一樣大）！各自的 1/3 倒出來會一樣高嗎？',
      left: { sizeScale: 1.0, shapeId: 'wide', n: 3, cutIndex: 0, selected: [1] },
      right: { sizeScale: 1.0, shapeId: 'tall', n: 3, cutIndex: 1, selected: [1] },
    },
    {
      id: 'scattered-pieces',
      label: '⑤ 課本9-3 跳著拿5/12',
      pill: '分散多塊實驗',
      story: '呼應課本第 134 頁！左邊連續拿 5 格，右邊分散跳著拿 5 格，都是同大水箱的 5/12，倒出來一樣多嗎？',
      left: { sizeScale: 1.0, shapeId: 'std', n: 12, cutIndex: 0, selected: [0, 1, 2, 3, 4] },
      right: { sizeScale: 1.0, shapeId: 'std', n: 12, cutIndex: 0, selected: [0, 2, 5, 7, 10] },
    },
    {
      id: 'same-denom-compare',
      label: '⑥ 課本9-4 2/5 vs 4/5',
      pill: '同分母比大小',
      story: '呼應課本第 135 頁！同樣大的水箱都平分 5 份，2 個 1/5（2/5）和 4 個 1/5（4/5）倒出來水位差剛好 2 倍！',
      left: { sizeScale: 1.0, shapeId: 'std', n: 5, cutIndex: 0, selected: [0, 1] },
      right: { sizeScale: 1.0, shapeId: 'std', n: 5, cutIndex: 0, selected: [0, 1, 2, 3] },
    },
    {
      id: 'make-one-whole',
      label: '⑦ 課本9-1 4/4＝1箱',
      pill: '認識 1 整份',
      story: '呼應課本第 129 頁！右邊拿滿 4 份（4/4）就是一整箱水！試著點左邊空白的第 4 格，把它湊成 4/4 看看！',
      left: { sizeScale: 1.0, shapeId: 'std', n: 4, cutIndex: 2, selected: [0, 1, 2] },
      right: { sizeScale: 1.0, shapeId: 'std', n: 4, cutIndex: 0, selected: [0, 1, 2, 3] },
    },
  ];

  // =========================================================================
  // THREE.JS SCENE SETUP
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
  controls.minDistance = 7.5;
  controls.maxDistance = 26;
  controls.enablePan = false;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0));
  const keyLight = new THREE.DirectionalLight(0xfffbeb, 0.9);
  keyLight.position.set(6, 10, 11);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.55);
  rimLight.position.set(-7, 5, -6);
  scene.add(rimLight);

  const tableGrid = new THREE.GridHelper(36, 36, 0xcbd5e1, 0xe2e8f0);
  tableGrid.position.y = BEAKER_Y - 0.04;
  tableGrid.material.transparent = true;
  tableGrid.material.opacity = 0.45;
  scene.add(tableGrid);

  const leftStation = new VariableTankStation('left', LEFT_X);
  const rightStation = new VariableTankStation('right', RIGHT_X);
  scene.add(leftStation.root);
  scene.add(rightStation.root);

  // Horizontal emerald alignment line spanning BOTH identical beakers when volumes match!
  const compLinePts = [
    new THREE.Vector3(LEFT_X - BEAKER_R - 0.25, 0, 0),
    new THREE.Vector3(RIGHT_X + BEAKER_R + 0.25, 0, 0),
  ];
  const compLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(compLinePts),
    new THREE.LineDashedMaterial({ color: 0x059669, dashSize: 0.24, gapSize: 0.14 })
  );
  compLine.computeLineDistances();
  compLine.visible = false;
  scene.add(compLine);

  let camAnim = null;
  function resetCamera(immediate = false) {
    const pos = new THREE.Vector3(0, 0.75, 14.2);
    const target = new THREE.Vector3(0, -0.15, 0);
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

  // =========================================================================
  // UI BINDINGS & CONTROLLER
  // =========================================================================
  const storyBanner = document.getElementById('story-banner');
  const storyPill = document.getElementById('story-pill');
  const storyText = document.getElementById('story-text');
  const verdictBadge = document.getElementById('verdict-badge');
  const vbSym = document.getElementById('vb-sym');
  const vbTitle = document.getElementById('vb-title');
  const vbDesc = document.getElementById('vb-desc');
  const stageHint = document.querySelector('.stage-hint');

  const btnRefFrame = document.getElementById('btn-ref-frame');
  const btnSound = document.getElementById('btn-sound');
  const btnPullFill = document.getElementById('btn-pull-fill');
  const btnAutoPour = document.getElementById('btn-auto-pour');
  const sliderPour = document.getElementById('slider-pour');
  const tiltDegLabel = document.getElementById('tilt-deg');
  const btnShake = document.getElementById('btn-shake');
  const btnReset = document.getElementById('btn-reset');
  const presetButtonsEl = document.getElementById('preset-buttons');

  const sideUI = {
    left: {
      station: leftStation,
      formulaEl: document.getElementById('left-formula'),
      stageTagEl: document.getElementById('left-stage-tag'),
      sizePillsEl: document.getElementById('left-size-pills'),
      shapeSegEl: document.getElementById('left-shape-seg'),
      denomEl: document.getElementById('left-denom'),
      numDecEl: document.getElementById('left-num-dec'),
      numIncEl: document.getElementById('left-num-inc'),
      numValEl: document.getElementById('left-num-val'),
      cutEl: document.getElementById('left-cut'),
    },
    right: {
      station: rightStation,
      formulaEl: document.getElementById('right-formula'),
      stageTagEl: document.getElementById('right-stage-tag'),
      sizePillsEl: document.getElementById('right-size-pills'),
      shapeSegEl: document.getElementById('right-shape-seg'),
      denomEl: document.getElementById('right-denom'),
      numDecEl: document.getElementById('right-num-dec'),
      numIncEl: document.getElementById('right-num-inc'),
      numValEl: document.getElementById('right-num-val'),
      cutEl: document.getElementById('right-cut'),
    },
  };

  let activePresetId = PRESETS[0].id;
  let autoPourTimers = [];
  let verdictShown = false;
  let showRefFrame = true;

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

  function hideVerdict() {
    verdictShown = false;
    verdictBadge.classList.add('hidden');
    if (stageHint) stageHint.style.opacity = '1';
    compLine.visible = false;
    leftStation.levelRing.visible = false;
    rightStation.levelRing.visible = false;
  }

  function clearPresetHighlight() {
    activePresetId = null;
    presetButtonsEl.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
  }

  function formatScaleDesc(scale) {
    const opt = SIZE_OPTIONS.find((s) => Math.abs(s.scale - scale) < 0.01);
    return opt ? `${opt.label} ${opt.desc}` : `${scale}× 水箱`;
  }

  function formatShapeName(shapeId) {
    const opt = SHAPE_OPTIONS.find((s) => s.id === shapeId);
    return opt ? opt.label : '標準';
  }

  function syncSideUI(sideKey) {
    const ui = sideUI[sideKey];
    const st = ui.station;
    const scaleOpt = SIZE_OPTIONS.find((s) => Math.abs(s.scale - st.sizeScale) < 0.01) || SIZE_OPTIONS[1];
    const shapeLabel = formatShapeName(st.shapeId);

    ui.formulaEl.textContent = `${scaleOpt.label} ${shapeLabel}箱的 ${st.numerator}/${st.n}`;
    ui.stageTagEl.textContent = `${scaleOpt.label} ${scaleOpt.desc}（${shapeLabel}）• 拿 ${st.numerator}/${st.n}`;
    ui.numValEl.textContent = String(st.numerator);
    ui.denomEl.value = String(st.n);

    // Sync size pills
    ui.sizePillsEl.querySelectorAll('.size-pill').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.dataset.scale) - st.sizeScale) < 0.01);
    });

    // Sync shape seg
    ui.shapeSegEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.shape === st.shapeId);
    });

    // Rebuild cut select options for current n
    const cuts = getCutOptions(st.n);
    if (st.cutIndex >= cuts.length) st.cutIndex = 0;
    ui.cutEl.innerHTML = '';
    cuts.forEach((c, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = c.name;
      ui.cutEl.appendChild(opt);
    });
    ui.cutEl.value = String(st.cutIndex);
  }

  function resetBothForEdit() {
    clearAutoTimers();
    hideVerdict();
    sliderPour.value = '0';
    tiltDegLabel.textContent = '0°';
    leftStation.resetWater();
    rightStation.resetWater();
  }

  function buildControlsForSide(sideKey) {
    const ui = sideUI[sideKey];
    const st = ui.station;

    // 1. Size multiplier pills
    ui.sizePillsEl.innerHTML = '';
    SIZE_OPTIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = 'size-pill';
      btn.dataset.scale = String(opt.scale);
      btn.textContent = opt.label;
      btn.title = opt.desc;
      btn.addEventListener('click', () => {
        clearPresetHighlight();
        st.sizeScale = opt.scale;
        resetBothForEdit();
        syncSideUI(sideKey);
        soundFX.playSnap();
        setStory(
          `改變水箱大小（${opt.label}）`,
          `${sideKey === 'left' ? '左' : '右'}水箱改成「${opt.label} ${opt.desc}」了！注意虛線 1× 參考框，水箱變大變小後，一樣的分數水量也會變喔！`
        );
      });
      ui.sizePillsEl.appendChild(btn);
    });

    // 2. Shape segmented buttons (same total volume at same sizeScale!)
    ui.shapeSegEl.innerHTML = '';
    SHAPE_OPTIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = 'seg-btn';
      btn.dataset.shape = opt.id;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        clearPresetHighlight();
        st.shapeId = opt.id;
        resetBothForEdit();
        syncSideUI(sideKey);
        soundFX.playSnap();
        setStory(
          `改變水箱形狀（${opt.label}）`,
          `${sideKey === 'left' ? '左' : '右'}水箱變成「${opt.label}」造型（總容量維持 ${st.sizeScale}× 不變）！倒進量杯驗證看看！`
        );
      });
      ui.shapeSegEl.appendChild(btn);
    });

    // 3. Denominator dropdown (2 ~ 12)
    ui.denomEl.innerHTML = '';
    DENOM_OPTIONS.forEach((n) => {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = `${n} 份`;
      ui.denomEl.appendChild(opt);
    });
    ui.denomEl.addEventListener('change', () => {
      clearPresetHighlight();
      const prevNum = st.numerator;
      st.n = Number(ui.denomEl.value);
      st.cutIndex = 0;
      st.selectedIndices = new Set();
      st.setNumeratorCount(Math.min(prevNum, st.n));
      resetBothForEdit();
      syncSideUI(sideKey);
      soundFX.playSlice();
      setStory(
        `平分成 ${st.n} 份`,
        `${sideKey === 'left' ? '左' : '右'}水箱改成平分 ${st.n} 份（每份 1/${st.n}），目前選了 ${st.numerator}/${st.n}！`
      );
    });

    // 4. Numerator stepper (- / +)
    ui.numDecEl.addEventListener('click', () => {
      if (st.numerator <= 1) return;
      clearPresetHighlight();
      st.setNumeratorCount(st.numerator - 1);
      resetBothForEdit();
      syncSideUI(sideKey);
      soundFX.playPop(st.numerator);
      setStory(
        `調整拿的份數（${st.numerator}/${st.n}）`,
        `${sideKey === 'left' ? '左' : '右'}水箱現在拿了 ${st.numerator} 份（${st.numerator}/${st.n}）！也可以直接點 3D 水箱跳著選格子！`
      );
    });

    ui.numIncEl.addEventListener('click', () => {
      if (st.numerator >= st.n) return;
      clearPresetHighlight();
      st.setNumeratorCount(st.numerator + 1);
      resetBothForEdit();
      syncSideUI(sideKey);
      soundFX.playPop(st.numerator);
      setStory(
        `調整拿的份數（${st.numerator}/${st.n}）`,
        `${sideKey === 'left' ? '左' : '右'}水箱現在拿了 ${st.numerator} 份（${st.numerator}/${st.n}）！${st.numerator === st.n ? '哇，拿滿全部就是 1 整箱喔！' : ''}`
      );
    });

    // 5. Cut style select
    ui.cutEl.addEventListener('change', () => {
      clearPresetHighlight();
      st.cutIndex = Number(ui.cutEl.value);
      resetBothForEdit();
      syncSideUI(sideKey);
      soundFX.playSlice();
    });
  }

  function applyPreset(preset) {
    activePresetId = preset.id;
    presetButtonsEl.querySelectorAll('.preset-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pid === preset.id);
    });

    const applySide = (st, cfg) => {
      st.sizeScale = cfg.sizeScale;
      st.shapeId = cfg.shapeId;
      st.n = cfg.n;
      st.cutIndex = cfg.cutIndex;
      st.selectedIndices = new Set(cfg.selected);
    };

    applySide(leftStation, preset.left);
    applySide(rightStation, preset.right);

    resetBothForEdit();
    syncSideUI('left');
    syncSideUI('right');
    soundFX.playSlice();
    setStory(preset.pill, preset.story);
  }

  function initPresets() {
    presetButtonsEl.innerHTML = '';
    PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.dataset.pid = p.id;
      btn.textContent = p.label;
      btn.addEventListener('click', () => applyPreset(p));
      presetButtonsEl.appendChild(btn);
    });
  }

  // =========================================================================
  // SMART PEDAGOGICAL VERDICT GENERATOR (Explains WHY volumes match or differ!)
  // =========================================================================
  function checkAndShowVerdict() {
    if (verdictShown) return;
    if (
      leftStation.extracted &&
      rightStation.extracted &&
      leftStation.pieceFillRatio < 0.04 &&
      rightStation.pieceFillRatio < 0.04 &&
      leftStation.beakerVolume > 0.02 &&
      rightStation.beakerVolume > 0.02
    ) {
      verdictShown = true;
      if (stageHint) stageHint.style.opacity = '0';

      const volL = leftStation.targetTotalVolume;
      const volR = rightStation.targetTotalVolume;
      const isEq = Math.abs(volL - volR) < 0.0025;
      const hL = leftStation.getBeakerWaterHeight();
      const hR = rightStation.getBeakerWaterHeight();

      leftStation.levelRing.position.y = 0.08 + hL;
      rightStation.levelRing.position.y = 0.08 + hR;
      leftStation.levelRing.material.color.setHex(isEq ? 0x059669 : 0xe11d48);
      rightStation.levelRing.material.color.setHex(isEq ? 0x059669 : 0xe11d48);
      leftStation.levelRing.visible = true;
      rightStation.levelRing.visible = true;

      const fL = `${leftStation.numerator}/${leftStation.n}`;
      const fR = `${rightStation.numerator}/${rightStation.n}`;
      const sameWhole = Math.abs(leftStation.sizeScale - rightStation.sizeScale) < 0.01;
      const sameFrac = leftStation.numerator * rightStation.n === rightStation.numerator * leftStation.n;

      if (isEq) {
        compLine.position.y = leftStation.getBeakerWaterWorldY();
        compLine.visible = true;
        verdictBadge.className = 'verdict-badge';
        vbSym.textContent = '＝';
        vbTitle.textContent = '兩杯水量一模一樣多！';
        if (!sameWhole) {
          vbDesc.textContent = `太神奇了！${formatScaleDesc(leftStation.sizeScale)}的 ${fL}，竟然和 ${formatScaleDesc(rightStation.sizeScale)}的 ${fR} 水量完全相等！`;
          setStory(
            '✨ 跨整體驚喜平手！',
            `大水箱切細一點、小水箱切大一點，倒出來竟然剛好一樣多！所以比分數時一定要同時看「整體大小」和「幾分之幾」！`,
            'success'
          );
        } else if (leftStation.shapeId !== rightStation.shapeId) {
          vbDesc.textContent = `雖然一個扁長、一個高瘦，但兩個水箱總容量一樣大，所以 ${fL} 倒出來一樣多！`;
          setStory(
            '✨ 同容量不同形狀，一樣高！',
            `形狀長短高矮不同沒關係，只要總容量一樣大，同樣的分數倒進相同量杯就一樣高！`,
            'success'
          );
        } else {
          vbDesc.textContent = `兩個水箱一樣大，不管怎麼切、連著拿還是跳著拿，${fL} 和 ${fR} 的水量完全一樣多！`;
          setStory(
            '✨ 水位完全一樣高！',
            `看那條綠色水平線！同一個整體下，不管切法或拿的位置怎麼換，水量都一模一樣！`,
            'success'
          );
        }
      } else {
        const leftBigger = volL > volR;
        verdictBadge.className = 'verdict-badge is-diff';
        vbSym.textContent = leftBigger ? '＞' : '＜';
        vbTitle.textContent = leftBigger ? '左邊量杯的水比較多！' : '右邊量杯的水比較多！';

        if (!sameWhole && sameFrac) {
          vbDesc.textContent = `雖然兩邊都是 ${fL}，但${leftBigger ? '左邊' : '右邊'}水箱比較大（${leftStation.sizeScale}× vs ${rightStation.sizeScale}×），所以裝的水更多！`;
          setStory(
            `關鍵發現：同樣是 ${fL}，大小卻不一樣！`,
            `因為整體水箱不一樣大！大水箱的 ${fL} 裝的水明顯比小水箱的 ${fL} 多，分數一定要看「是誰的」幾分之幾！`,
            'warn'
          );
        } else if (!sameWhole) {
          vbDesc.textContent = `${formatScaleDesc(leftStation.sizeScale)}的 ${fL} ${leftBigger ? '>' : '<'} ${formatScaleDesc(rightStation.sizeScale)}的 ${fR}！整體大小會改變分數的實際量！`;
          setStory(
            '👀 整體變了，大小順序也可能反轉！',
            `不能只看分數數字喔！左邊（${leftStation.sizeScale}× 的 ${fL}）和右邊（${rightStation.sizeScale}× 的 ${fR}）倒進相同量杯，高低一眼就清楚！`,
            'warn'
          );
        } else {
          vbDesc.textContent = `同樣 ${leftStation.sizeScale}× 水箱裡，${fL} ${leftBigger ? '>' : '<'} ${fR}！`;
          setStory(
            `水位差超明顯！${fL} ${leftBigger ? '>' : '<'} ${fR}`,
            `兩個水箱一樣大時，倒進一模一樣的量杯，一眼就能看出 ${leftBigger ? fL : fR} 的水量比較多！`,
            'warn'
          );
        }
      }
      soundFX.playFullChime();
    }
  }

  // =========================================================================
  // BUTTON EVENTS & 3D RAYCASTING
  // =========================================================================
  btnRefFrame.addEventListener('click', () => {
    showRefFrame = !showRefFrame;
    btnRefFrame.classList.toggle('active', showRefFrame);
    leftStation.refFrameGroup.visible = showRefFrame;
    rightStation.refFrameGroup.visible = showRefFrame;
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
      '👀 先猜猜看！哪一邊倒出來會比較高？',
      '兩邊選好的格子都裝滿藍色的水了！先讓小朋友舉手猜「左邊多、右邊多、還是一樣多」，再按「🫗 自動傾斜倒水」或自己拉滑桿揭曉！',
      'warn'
    );
  });

  btnAutoPour.addEventListener('click', () => {
    clearAutoTimers();
    hideVerdict();
    btnAutoPour.disabled = true;

    const beginTilt = () => {
      setStory('🫗 傾斜倒進標準量杯中…', '注意看兩個一模一樣的大玻璃量杯，誰的水位爬得比較高！');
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
      setStory('💧 取出裝滿水！', '先把左右選中的格子取出裝滿水…');
      autoPourTimers.push(setTimeout(beginTilt, 1020));
    } else {
      beginTilt();
    }
  });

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
    resetBothForEdit();
    setStory('重新開始', '已倒空量杯！可以自由調整上方任一個變量，或直接點 3D 水箱裡的多個格子做實驗！');
  });

  // 3D Raycasting: Click ANY cell inside either 3D tank to toggle multi-selection!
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
      clearPresetHighlight();
      const { station, pieceIndex } = hits[0].object.userData;
      station.togglePieceSelection(pieceIndex);
      resetBothForEdit();
      syncSideUI(station.sideKey);
      soundFX.playPop(station.numerator);
      setStory(
        `已選 ${station.numerator}/${station.n} 份！`,
        `${station.sideKey === 'left' ? '左' : '右'}水箱目前共選了 ${station.numerator} 塊（${station.numerator}/${station.n}）！再點一次可取消，跳著選也沒關係喔！`
      );
    }
  });

  window.addEventListener('resize', () => {
    const w = canvasHost.clientWidth;
    const h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  // --- Main Render Loop ---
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

  buildControlsForSide('left');
  buildControlsForSide('right');
  initPresets();
  applyPreset(PRESETS[0]);
  animate();
})(window);
