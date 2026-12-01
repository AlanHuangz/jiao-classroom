// Upright 3D Transparent Circular Glass Bottle Containers (Wine-Bottle / Flat-Flask Concept)
// Exact 2D convex polygon half-plane clipping for 360-degree gravity-accurate water levels,
// animated sloshing waves, openable/sealable dashed sliding gates & falling waterfall streams.
(function (global) {
  'use strict';

  const THREE = global.THREE;

  const R_OUT = 2.86;
  const R_IN = 2.72;
  const DEPTH_OUT = 1.18;
  const DEPTH_IN = 0.98;
  const HALF_D_IN = DEPTH_IN / 2;
  const HALF_D_OUT = DEPTH_OUT / 2;

  // --- Exact 2D Geometry Helpers ---

  function polygonArea(pts) {
    let a = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      a += p.x * q.y - q.x * p.y;
    }
    return Math.abs(a) * 0.5;
  }

  function polygonCentroid(pts) {
    let cx = 0;
    let cy = 0;
    let area2 = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      const cross = p.x * q.y - q.x * p.y;
      area2 += cross;
      cx += (p.x + q.x) * cross;
      cy += (p.y + q.y) * cross;
    }
    if (Math.abs(area2) < 1e-6) return { x: 0, y: 0 };
    return { x: cx / (3 * area2), y: cy / (3 * area2) };
  }

  // Sutherland-Hodgman clip of convex polygon by half-plane: dot(p, u) <= h
  function clipPolygonHalfPlane(pts, ux, uy, h) {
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
        out.push({
          x: prev.x + t * (cur.x - prev.x),
          y: prev.y + t * (cur.y - prev.y),
        });
      }
      if (curIn) {
        out.push(cur);
      }
      prev = cur;
      prevVal = curVal;
      prevIn = curIn;
    }
    return out;
  }

  // Build exact CCW convex polygon for a vertical strip [x0, x1] inside circle radius r
  function buildStripPolygon(x0, x1, r, arcSteps = 18) {
    const pad = 0.045;
    const rSafe = r - 0.03;
    const ax = x0 <= -r + 0.06 ? -rSafe : x0 + pad;
    const bx = x1 >= r - 0.06 ? rSafe : x1 - pad;
    const pts = [];

    // Bottom arc: ax -> bx (y < 0)
    for (let i = 0; i <= arcSteps; i++) {
      const u = i / arcSteps;
      const x = ax + (bx - ax) * u;
      const y = -Math.sqrt(Math.max(0, rSafe * rSafe - x * x));
      pts.push({ x, y });
    }
    // Top arc: bx -> ax (y > 0)
    for (let i = 0; i <= arcSteps; i++) {
      const u = i / arcSteps;
      const x = bx - (bx - ax) * u;
      const y = Math.sqrt(Math.max(0, rSafe * rSafe - x * x));
      pts.push({ x, y });
    }

    // Deduplicate near-identical endpoints (at leftmost/rightmost tips where y=0)
    const clean = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = clean.length ? clean[clean.length - 1] : null;
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.004) {
        clean.push(p);
      }
    }
    if (
      clean.length > 2 &&
      Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) < 0.004
    ) {
      clean.pop();
    }
    return clean;
  }

  // Build exact CCW convex polygon for a 90-degree quarter-circle sector [a0, a1]
  function buildQuarterPolygon(a0, a1, r, arcSteps = 22) {
    const rSafe = r - 0.03;
    const hubOff = 0.055; // small clearance from dividing walls
    const midA = 0.5 * (a0 + a1);
    const sx = Math.cos(midA) >= 0 ? 1 : -1;
    const sy = Math.sin(midA) >= 0 ? 1 : -1;

    // Corner near origin offset slightly inside the quadrant
    const corner = { x: sx * hubOff, y: sy * hubOff };
    const pts = [corner];

    // Clip angles slightly so radial edges have clean clearance from the divider walls
    const dAng = Math.asin(Math.min(0.5, hubOff / rSafe));
    const aa = a0 + dAng;
    const bb = a1 - dAng;
    for (let i = 0; i <= arcSteps; i++) {
      const a = aa + ((bb - aa) * i) / arcSteps;
      pts.push({ x: rSafe * Math.cos(a), y: rSafe * Math.sin(a) });
    }
    return pts;
  }

  // Procedural dashed gate texture (turns the worksheet dividing line into an openable/closable mechanism)
  function createDashedGateTexture(bgHex, dashHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 128);

    // Subtle glossy glass/acrylic sheen
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Iconic bold dashed line down the center
    ctx.strokeStyle = dashHex;
    ctx.lineWidth = 10;
    ctx.setLineDash([22, 16]);
    ctx.beginPath();
    ctx.moveTo(14, 64);
    ctx.lineTo(242, 64);
    ctx.stroke();

    // Clean frame border
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  // Back glass panel texture echoing the worksheet's pastel green circle & subtle chamber numbers
  function createBackGlassTexture(type) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const cx = 256;
    const cy = 256;
    const r = 246;

    ctx.fillStyle = '#e7f4d2';
    ctx.fillRect(0, 0, 512, 512);

    const grad = ctx.createRadialGradient(cx - 50, cy - 50, 20, cx, cy, r);
    grad.addColorStop(0, '#f3fae6');
    grad.addColorStop(1, '#d8ecb8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle dashed dividing guide lines on the back glass (visible even when a gate opens!)
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 12]);
    if (type === 'vertical') {
      [-0.5, 0, 0.5].forEach((fx) => {
        const x = cx + fx * r;
        const dy = Math.sqrt(Math.max(0, r * r - (fx * r) * (fx * r)));
        ctx.beginPath();
        ctx.moveTo(x, cy - dy);
        ctx.lineTo(x, cy + dy);
        ctx.stroke();
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.stroke();
    }

    // Friendly chamber numbers lightly printed on the back glass
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
    ctx.font = '900 44px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (type === 'vertical') {
      [-0.73, -0.25, 0.25, 0.73].forEach((fx, i) => {
        ctx.fillText(String(i + 1), cx + fx * r, cy);
      });
    } else {
      // Chamber 1: Top-Left, 2: Bottom-Left, 3: Bottom-Right, 4: Top-Right
      // (Note canvas Y increases downward: -y in 3D is +y in canvas!)
      const coords = [
        [-0.44, -0.44], // 1: Top-Left
        [-0.44, 0.44],  // 2: Bottom-Left
        [0.44, 0.44],   // 3: Bottom-Right
        [0.44, -0.44],  // 4: Top-Right
      ];
      coords.forEach(([fx, fy], i) => {
        ctx.fillText(String(i + 1), cx + fx * r, cy + fy * r);
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // Dynamic 3D Extruded Water Chamber (exact polygon clipped to gravity level + animated wave top!)
  class BottleWaterChamber {
    constructor(id, poly2D) {
      this.id = id;
      this.poly = poly2D; // CCW convex polygon in local (x, y)
      this.maxArea = polygonArea(poly2D);
      this.area = 0; // current water 2D cross-section area (volume = area * DEPTH_IN)
      this.centroid = polygonCentroid(poly2D);
      this.waterLevelH = -10; // current surface world height along u_local

      // Build reusable dynamic geometry (supports up to 80 perimeter vertices)
      this.waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.22,
        roughness: 0.1,
        metalness: 0.04,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      });

      this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.waterMat);
      this.mesh.visible = false;
      this.mesh.renderOrder = 2;

      // Bright sparkling surface meniscus ribbon on the free water top edge (super clear for 3rd graders!)
      this.meniscusMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      });
      this.meniscusMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.meniscusMat);
      this.meniscusMesh.visible = false;
      this.meniscusMesh.renderOrder = 3;
    }

    get fillRatio() {
      return Math.max(0, Math.min(1, this.area / this.maxArea));
    }

    // Solve exact height h such that Area(poly clipped by dot(p, u) <= h) == this.area
    solveSurfaceLevel(ux, uy) {
      let minH = Infinity;
      let maxH = -Infinity;
      for (let i = 0; i < this.poly.length; i++) {
        const p = this.poly[i];
        const d = p.x * ux + p.y * uy;
        if (d < minH) minH = d;
        if (d > maxH) maxH = d;
      }
      this._minH = minH;
      this._maxH = maxH;

      if (this.area <= 1e-4) {
        this.waterLevelH = minH;
        return minH;
      }
      if (this.area >= this.maxArea - 1e-4) {
        this.waterLevelH = maxH;
        return maxH;
      }

      let lo = minH;
      let hi = maxH;
      for (let iter = 0; iter < 13; iter++) {
        const mid = 0.5 * (lo + hi);
        const clipped = clipPolygonHalfPlane(this.poly, ux, uy, mid);
        const a = clipped.length >= 3 ? polygonArea(clipped) : 0;
        if (a < this.area) lo = mid;
        else hi = mid;
      }
      this.waterLevelH = 0.5 * (lo + hi);
      return this.waterLevelH;
    }

    // Rebuild 3D extruded water prism + rippling top surface meniscus
    updateMesh(ux, uy, time, waveAmp) {
      if (this.area <= 0.004) {
        this.mesh.visible = false;
        this.meniscusMesh.visible = false;
        return;
      }

      const h = this.solveSurfaceLevel(ux, uy);
      const isFull = this.fillRatio >= 0.992;
      const clipped = isFull
        ? this.poly
        : clipPolygonHalfPlane(this.poly, ux, uy, h);

      if (clipped.length < 3) {
        this.mesh.visible = false;
        this.meniscusMesh.visible = false;
        return;
      }

      this.mesh.visible = true;

      // Subdivide the free top surface edge (points lying on dot(p, u) ≈ h) so we can animate lively waves!
      const tx = uy;  // tangent along water surface
      const ty = -ux;
      const polyWithWave = [];
      const surfaceEdgePts = [];

      const n = clipped.length;
      for (let i = 0; i < n; i++) {
        const p0 = clipped[i];
        const p1 = clipped[(i + 1) % n];
        const onSurf0 = !isFull && Math.abs(p0.x * ux + p0.y * uy - h) < 0.015;
        const onSurf1 = !isFull && Math.abs(p1.x * ux + p1.y * uy - h) < 0.015;

        polyWithWave.push(p0);
        if (onSurf0 && onSurf1) {
          const segs = 12;
          surfaceEdgePts.push(p0);
          for (let s = 1; s < segs; s++) {
            const f = s / segs;
            const bx = p0.x + (p1.x - p0.x) * f;
            const by = p0.y + (p1.y - p0.y) * f;
            const along = bx * tx + by * ty;
            // Smooth wave tapered at walls so water never pokes outside glass
            const wallFade = Math.sin(f * Math.PI);
            const ripple =
              (0.022 + waveAmp * 0.13) *
              wallFade *
              (Math.sin(along * 3.8 - time * 7.5 + this.id) * 0.65 +
                Math.cos(along * 6.2 + time * 10.2) * 0.35);
            const wp = { x: bx + ux * ripple, y: by + uy * ripple };
            polyWithWave.push(wp);
            surfaceEdgePts.push(wp);
          }
          surfaceEdgePts.push(p1);
        }
      }

      // Compute centroid of clipped polygon for clean fan triangulation (always inside convex poly!)
      const m = polyWithWave.length;
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < m; i++) {
        cx += polyWithWave[i].x;
        cy += polyWithWave[i].y;
      }
      cx /= m;
      cy /= m;

      // Clean separate vertices & explicit normals per face (Front, Back, Side)
      // Guarantees zero stale WebGL normal buffers and crisp glass-water shading!
      const posList = [];
      const normList = [];

      // 1. Front cap (exact normal 0, 0, +1)
      for (let i = 0; i < m; i++) {
        const p0 = polyWithWave[i];
        const p1 = polyWithWave[(i + 1) % m];
        posList.push(
          cx, cy, HALF_D_IN,
          p0.x, p0.y, HALF_D_IN,
          p1.x, p1.y, HALF_D_IN
        );
        normList.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
      }

      // 2. Back cap (exact normal 0, 0, -1)
      for (let i = 0; i < m; i++) {
        const p0 = polyWithWave[i];
        const p1 = polyWithWave[(i + 1) % m];
        posList.push(
          cx, cy, -HALF_D_IN,
          p1.x, p1.y, -HALF_D_IN,
          p0.x, p0.y, -HALF_D_IN
        );
        normList.push(0, 0, -1, 0, 0, -1, 0, 0, -1);
      }

      // 3. Extruded perimeter side walls (exact outward 2D edge normals)
      for (let i = 0; i < m; i++) {
        const p0 = polyWithWave[i];
        const p1 = polyWithWave[(i + 1) % m];
        const ex = p1.x - p0.x;
        const ey = p1.y - p0.y;
        const len = Math.hypot(ex, ey) || 1;
        // Outward normal for CCW polygon edge (p0 -> p1) is (ey, -ex)
        const nx = ey / len;
        const ny = -ex / len;

        // Triangle 1: (p0, +z), (p0, -z), (p1, +z)
        posList.push(
          p0.x, p0.y, HALF_D_IN,
          p0.x, p0.y, -HALF_D_IN,
          p1.x, p1.y, HALF_D_IN
        );
        normList.push(nx, ny, 0, nx, ny, 0, nx, ny, 0);

        // Triangle 2: (p1, +z), (p0, -z), (p1, -z)
        posList.push(
          p1.x, p1.y, HALF_D_IN,
          p0.x, p0.y, -HALF_D_IN,
          p1.x, p1.y, -HALF_D_IN
        );
        normList.push(nx, ny, 0, nx, ny, 0, nx, ny, 0);
      }

      // Replace geometry cleanly so WebGL never reads mismatched attribute lengths
      const newGeo = new THREE.BufferGeometry();
      newGeo.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
      newGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normList, 3));
      if (this.mesh.geometry) this.mesh.geometry.dispose();
      this.mesh.geometry = newGeo;

      // Update sparkling bright meniscus ribbon right along the free water surface
      if (surfaceEdgePts.length >= 2) {
        this.meniscusMesh.visible = true;
        const sCount = surfaceEdgePts.length;
        const mPos = [];
        for (let i = 0; i < sCount - 1; i++) {
          const p0 = surfaceEdgePts[i];
          const p1 = surfaceEdgePts[i + 1];
          // Quad along top edge from -HALF_D_IN to +HALF_D_IN
          mPos.push(
            p0.x, p0.y, HALF_D_IN + 0.012,
            p0.x, p0.y, -HALF_D_IN - 0.012,
            p1.x, p1.y, HALF_D_IN + 0.012,
            p1.x, p1.y, HALF_D_IN + 0.012,
            p0.x, p0.y, -HALF_D_IN - 0.012,
            p1.x, p1.y, -HALF_D_IN - 0.012
          );
        }
        const newMenGeo = new THREE.BufferGeometry();
        newMenGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
        if (this.meniscusMesh.geometry) this.meniscusMesh.geometry.dispose();
        this.meniscusMesh.geometry = newMenGeo;
      } else {
        this.meniscusMesh.visible = false;
      }

      // Rich vibrant sky-blue water
      if (this.fillRatio >= 0.975) {
        this.waterMat.color.setHex(0x0ea5e9);
        this.waterMat.emissive.setHex(0x0369a1);
        this.waterMat.emissiveIntensity = 0.24;
      } else {
        this.waterMat.color.setHex(0x22b8ff);
        this.waterMat.emissive.setHex(0x0284c7);
        this.waterMat.emissiveIntensity = 0.2;
      }
    }
  }

  // Main Upright 3D Transparent Round Bottle Class
  class UprightFractionBottle {
    constructor(type, soundFX) {
      this.type = type; // 'vertical' | 'cross'
      this.soundFX = soundFX;

      this.root = new THREE.Group();
      this.bottleGroup = new THREE.Group(); // rotates in X-Y plane around Z (like turning a flat round bottle!)
      this.root.add(this.bottleGroup);

      this.chambers = [];
      this.gates = [];
      this.interactiveGateMeshes = [];

      // Bottle rotation & shake state
      this.targetRotZ = 0; // radians around Z (-PI/2 = 90 deg clockwise)
      this.rotZ = 0;
      this.prevRotZ = 0;

      // Shake oscillator (side-to-side & gentle tilt wobble)
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeAmp = 0;

      // Slosh angle spring-damper
      this.sloshAngle = 0;
      this.sloshVel = 0;
      this.waveEnergy = [0, 0, 0, 0];

      // Faucet filling state
      this.faucetActive = false;
      this.faucetChamber = 0;
      this.faucetTargetRatio = 1.0;

      this.overflowBlocked = false;
      this.onStateChange = null;

      this._buildBottleShell();
      this._buildChambersAndGates();
      this._buildPourJet();
      this._buildDroplets();
    }

    _buildBottleShell() {
      // Soft shadow beneath upright standing circular bottle
      const sc = document.createElement('canvas');
      sc.width = 256;
      sc.height = 128;
      const sctx = sc.getContext('2d');
      const sg = sctx.createRadialGradient(128, 64, 14, 128, 64, 118);
      sg.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
      sg.addColorStop(0.65, 'rgba(15, 23, 42, 0.1)');
      sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 256, 128);
      const shadowTex = new THREE.CanvasTexture(sc);

      const shadowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(R_OUT * 2.25, 2.2),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
      );
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -R_OUT - 0.34;
      this.root.add(shadowMesh);

      // Clean sleek minimal stand feet (stays fixed under the rotating bottle)
      const standMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.4,
        metalness: 0.15,
      });
      const baseBar = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.14, 1.5), standMat);
      baseBar.position.y = -R_OUT - 0.26;
      this.root.add(baseBar);

      // Curved glass outer cylindrical drum wall (axis along Z!)
      const rimWallGeo = new THREE.CylinderGeometry(R_OUT, R_OUT, DEPTH_OUT, 72, 1, true);
      rimWallGeo.rotateX(Math.PI / 2);
      const rimWallMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        metalness: 0.06,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rimWall = new THREE.Mesh(rimWallGeo, rimWallMat);
      rimWall.renderOrder = 6;
      this.bottleGroup.add(rimWall);

      // Crisp dark circular front & back rim outlines (makes the circle shape read instantly like the textbook!)
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.3,
        metalness: 0.2,
      });
      [-HALF_D_OUT, HALF_D_OUT].forEach((zPos) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(R_OUT - 0.02, 0.055, 16, 84), frameMat);
        ring.position.z = zPos;
        this.bottleGroup.add(ring);
      });

      // Back circular glass plate with pastel green worksheet tint & faint chamber numbers
      const backTex = createBackGlassTexture(this.type);
      const backDisc = new THREE.Mesh(
        new THREE.CircleGeometry(R_OUT - 0.02, 72),
        new THREE.MeshStandardMaterial({
          map: backTex,
          roughness: 0.42,
          metalness: 0.02,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        })
      );
      backDisc.position.z = -HALF_D_OUT + 0.02;
      backDisc.renderOrder = 0;
      backDisc.userData = { kind: 'bottle', container: this };
      this.bottleHitMesh = backDisc;
      this.bottleGroup.add(backDisc);

      // Front crystal-clear transparent glass plate (subtle specular sheen, never blocks water!)
      const frontDisc = new THREE.Mesh(
        new THREE.CircleGeometry(R_OUT - 0.03, 72),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.05,
          metalness: 0.05,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
      );
      frontDisc.position.z = HALF_D_OUT - 0.01;
      frontDisc.renderOrder = 7;
      this.bottleGroup.add(frontDisc);
    }

    _buildChambersAndGates() {
      this._gateTexClosed = createDashedGateTexture('#f59e0b', '#ffffff');
      this._gateTexOpen = createDashedGateTexture('#10b981', '#ecfdf5');

      if (this.type === 'vertical') {
        const xs = [-R_IN, -R_IN * 0.5, 0, R_IN * 0.5, R_IN];
        for (let i = 0; i < 4; i++) {
          const poly = buildStripPolygon(xs[i], xs[i + 1], R_IN);
          const ch = new BottleWaterChamber(i, poly);
          this.chambers.push(ch);
          this.bottleGroup.add(ch.mesh);
          this.bottleGroup.add(ch.meniscusMesh);
        }

        // 3 vertical divider walls at x = -R/2, 0, +R/2
        const wallXs = [-R_IN * 0.5, 0, R_IN * 0.5];
        wallXs.forEach((wx, idx) => {
          const halfChord = Math.sqrt(Math.max(0, R_IN * R_IN - wx * wx));
          const gate = this._createDividerWithGate({
            id: idx,
            label: `閘門 ${idx + 1}↔${idx + 2}`,
            chamberA: idx,
            chamberB: idx + 1,
            center: new THREE.Vector3(wx, 0, 0),
            length: halfChord * 2,
            angleZ: Math.PI / 2, // wall runs vertically along Y
            normalAtoB: new THREE.Vector2(1, 0),
            gateLength: Math.min(2.2, halfChord * 1.15),
          });
          this.gates.push(gate);
        });
      } else {
        // Cross bottle: 4 identical 90-degree sectors!
        // Numbered so Chamber 1 (Top-Left) sits directly above Chamber 2 (Bottom-Left) for instant downward pour!
        // Chamber 1: Top-Left     [PI/2, PI]
        // Chamber 2: Bottom-Left  [PI, 3PI/2]
        // Chamber 3: Bottom-Right [3PI/2, 2PI]
        // Chamber 4: Top-Right    [0, PI/2]
        const sectorAngles = [
          [Math.PI / 2, Math.PI],       // 1: Top-Left
          [Math.PI, Math.PI * 1.5],     // 2: Bottom-Left
          [Math.PI * 1.5, Math.PI * 2], // 3: Bottom-Right
          [0, Math.PI / 2],             // 4: Top-Right
        ];
        for (let i = 0; i < 4; i++) {
          const poly = buildQuarterPolygon(sectorAngles[i][0], sectorAngles[i][1], R_IN);
          const ch = new BottleWaterChamber(i, poly);
          this.chambers.push(ch);
          this.bottleGroup.add(ch.mesh);
          this.bottleGroup.add(ch.meniscusMesh);
        }

        // Central circular hub axle where the 4 cross walls meet
        const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, DEPTH_OUT + 0.08, 24);
        hubGeo.rotateX(Math.PI / 2);
        const hub = new THREE.Mesh(
          hubGeo,
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.25 })
        );
        this.bottleGroup.add(hub);

        // 4 radial divider walls with gates:
        // Gate 0: 1↔2 (left horizontal radius: x in [-R_IN, -0.14], y = 0)  normal 1->2 = (0, -1)
        // Gate 1: 2↔3 (bottom vertical radius: x = 0, y in [-R_IN, -0.14])  normal 2->3 = (+1, 0)
        // Gate 2: 3↔4 (right horizontal radius: x in [0.14, R_IN], y = 0)   normal 3->4 = (0, +1)
        // Gate 3: 4↔1 (top vertical radius: x = 0, y in [0.14, R_IN])       normal 4->1 = (-1, 0)
        const wallLen = R_IN - 0.14;
        const midR = 0.14 + wallLen / 2;
        const radialDefs = [
          {
            id: 0,
            label: '閘門 1↔2',
            chamberA: 0,
            chamberB: 1,
            center: new THREE.Vector3(-midR, 0, 0),
            angleZ: 0,
            normalAtoB: new THREE.Vector2(0, -1),
          },
          {
            id: 1,
            label: '閘門 2↔3',
            chamberA: 1,
            chamberB: 2,
            center: new THREE.Vector3(0, -midR, 0),
            angleZ: Math.PI / 2,
            normalAtoB: new THREE.Vector2(1, 0),
          },
          {
            id: 2,
            label: '閘門 3↔4',
            chamberA: 2,
            chamberB: 3,
            center: new THREE.Vector3(midR, 0, 0),
            angleZ: 0,
            normalAtoB: new THREE.Vector2(0, 1),
          },
          {
            id: 3,
            label: '閘門 4↔1',
            chamberA: 3,
            chamberB: 0,
            center: new THREE.Vector3(0, midR, 0),
            angleZ: Math.PI / 2,
            normalAtoB: new THREE.Vector2(-1, 0),
          },
        ];

        radialDefs.forEach((d) => {
          const gate = this._createDividerWithGate({
            id: d.id,
            label: d.label,
            chamberA: d.chamberA,
            chamberB: d.chamberB,
            center: d.center,
            length: wallLen,
            angleZ: d.angleZ,
            normalAtoB: d.normalAtoB,
            gateLength: 1.56,
          });
          this.gates.push(gate);
        });
      }
    }

    // Build an interior glass divider wall split into fixed ends + a mechanical sliding/pull-out dashed gate in the middle
    _createDividerWithGate(opts) {
      const wallGroup = new THREE.Group();
      wallGroup.position.copy(opts.center);
      wallGroup.rotation.z = opts.angleZ;

      const wallThick = 0.085;
      const totalLen = opts.length;
      const gateLen = Math.min(opts.gateLength, totalLen - 0.36);
      const sideLen = Math.max(0.14, (totalLen - gateLen) / 2);

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.35,
        metalness: 0.25,
      });

      // Fixed wall pillars on both ends of the divider
      [-1, 1].forEach((dir) => {
        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(sideLen, wallThick, DEPTH_IN + 0.06),
          frameMat
        );
        seg.position.set(dir * (gateLen / 2 + sideLen / 2), 0, 0);
        wallGroup.add(seg);

        // Small rubber gasket stopper collar
        const collar = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, wallThick + 0.07, DEPTH_IN + 0.1),
          frameMat
        );
        collar.position.set(dir * (gateLen / 2 + 0.02), 0, 0);
        wallGroup.add(collar);
      });

      // Mechanical Gate Door: when CLOSED it seals the slot flush; when OPEN it slides forward/splits open cleanly!
      // Splitting into twin sliding pocket doors (sliding outward into the left & right wall pockets!) looks SO clean
      // and leaves a completely unobstructed clear passage for the waterfall to pour straight through!
      const halfGate = gateLen / 2;
      const doorMat = new THREE.MeshStandardMaterial({
        map: this._gateTexClosed,
        roughness: 0.28,
        metalness: 0.06,
      });

      const leftLeaf = new THREE.Mesh(
        new THREE.BoxGeometry(halfGate - 0.015, wallThick + 0.05, DEPTH_IN + 0.08),
        doorMat
      );
      leftLeaf.position.set(-halfGate / 2, 0, 0);
      leftLeaf.renderOrder = 5;
      wallGroup.add(leftLeaf);

      const rightLeaf = new THREE.Mesh(
        new THREE.BoxGeometry(halfGate - 0.015, wallThick + 0.05, DEPTH_IN + 0.08),
        doorMat
      );
      rightLeaf.position.set(halfGate / 2, 0, 0);
      rightLeaf.renderOrder = 5;
      wallGroup.add(rightLeaf);

      // Tactile clickable center latch knob protruding slightly on the front glass so kids can click/tap it directly!
      const knobMat = new THREE.MeshStandardMaterial({
        color: 0xea580c,
        emissive: 0xc2410c,
        emissiveIntensity: 0.18,
        roughness: 0.25,
        metalness: 0.15,
      });
      const knobGeo = new THREE.CylinderGeometry(0.18, 0.2, 0.22, 20);
      knobGeo.rotateX(Math.PI / 2);
      const knob = new THREE.Mesh(knobGeo, knobMat);
      knob.position.set(0, 0, HALF_D_OUT + 0.09);
      knob.renderOrder = 8;
      wallGroup.add(knob);

      // Generous invisible click target covering the whole gate
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(gateLen + 0.35, 0.65, DEPTH_OUT + 0.45),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      wallGroup.add(hitBox);

      // Animated waterfall stream mesh pouring straight through this gate opening!
      const streamGeo = new THREE.BoxGeometry(gateLen * 0.62, 1.35, DEPTH_IN * 0.72);
      const streamMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.3,
        roughness: 0.1,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      });
      const streamMesh = new THREE.Mesh(streamGeo, streamMat);
      streamMesh.visible = false;
      streamMesh.renderOrder = 4;
      wallGroup.add(streamMesh);

      this.bottleGroup.add(wallGroup);

      // Compute gate endpoints in local bottle space for exact gravity elevation checks
      const cosA = Math.cos(opts.angleZ);
      const sinA = Math.sin(opts.angleZ);
      const pStart = {
        x: opts.center.x - cosA * (gateLen * 0.46),
        y: opts.center.y - sinA * (gateLen * 0.46),
      };
      const pEnd = {
        x: opts.center.x + cosA * (gateLen * 0.46),
        y: opts.center.y + sinA * (gateLen * 0.46),
      };

      const localNormalY = -sinA * opts.normalAtoB.x + cosA * opts.normalAtoB.y;
      const localNormalYSign = localNormalY >= 0 ? 1 : -1;

      const gateObj = {
        id: opts.id,
        label: opts.label,
        chamberA: opts.chamberA,
        chamberB: opts.chamberB,
        normalAtoB: opts.normalAtoB.clone().normalize(),
        localNormalYSign,
        center: opts.center.clone(),
        pStart,
        pEnd,
        halfGate,
        isOpen: false,
        openProgress: 0,
        leftLeaf,
        rightLeaf,
        doorMat,
        knob,
        knobMat,
        streamMesh,
        flowRate: 0,
        hovered: false,
      };

      const meta = { kind: 'gate', container: this, gateIndex: opts.id };
      leftLeaf.userData = meta;
      rightLeaf.userData = meta;
      knob.userData = meta;
      hitBox.userData = meta;
      this.interactiveGateMeshes.push(leftLeaf, rightLeaf, knob, hitBox);

      return gateObj;
    }

    // Animated blue pour jet when filling Chamber 1
    _buildPourJet() {
      this.pourGroup = new THREE.Group();
      this.pourGroup.visible = false;

      const spoutMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.25,
        metalness: 0.65,
      });
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.45, 20), spoutMat);
      spout.position.y = 0.22;
      this.pourGroup.add(spout);

      const jetMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        transparent: true,
        opacity: 0.86,
      });
      this.pourJet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.0, 16), jetMat);
      this.pourJet.position.y = -0.5;
      this.pourGroup.add(this.pourJet);

      this.root.add(this.pourGroup);
    }

    _buildDroplets() {
      const count = 42;
      this._drops = [];
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        this._drops.push({ active: false, x: 0, y: -20, z: 0, vx: 0, vy: 0, life: 0, maxLife: 0.35 });
        arr[i * 3 + 1] = -20;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xe0f2fe,
        size: 0.15,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      this.droplets = new THREE.Points(geo, mat);
      this.droplets.renderOrder = 6;
      this.root.add(this.droplets);
    }

    _spawnWorldDrop(wx, wy, vx, vy) {
      for (let i = 0; i < this._drops.length; i++) {
        const d = this._drops[i];
        if (!d.active) {
          d.active = true;
          d.x = wx;
          d.y = wy;
          d.z = (Math.random() - 0.5) * (DEPTH_IN * 0.65);
          d.vx = vx;
          d.vy = vy;
          d.life = 0;
          d.maxLife = 0.25 + Math.random() * 0.22;
          return;
        }
      }
    }

    // --- Public Controls ---

    setGateOpen(index, isOpen, silent = false) {
      const g = this.gates[index];
      if (!g || g.isOpen === isOpen) return;

      // Single-gate rule: opening any gate automatically closes all other gates on this bottle!
      if (isOpen) {
        this.gates.forEach((other, idx) => {
          if (idx !== index && other.isOpen) {
            other.isOpen = false;
            other.doorMat.map = this._gateTexClosed;
            other.doorMat.needsUpdate = true;
            other.knobMat.color.setHex(0xea580c);
            other.knobMat.emissive.setHex(0xc2410c);
          }
        });
      }

      g.isOpen = !!isOpen;
      g.doorMat.map = g.isOpen ? this._gateTexOpen : this._gateTexClosed;
      g.doorMat.needsUpdate = true;
      g.knobMat.color.setHex(g.isOpen ? 0x059669 : 0xea580c);
      g.knobMat.emissive.setHex(g.isOpen ? 0x047857 : 0xc2410c);
      if (!silent && this.soundFX) {
        this.soundFX.playGate(g.isOpen);
      }
      if (this.onStateChange) this.onStateChange();
    }

    toggleGate(index) {
      const g = this.gates[index];
      if (g) this.setGateOpen(index, !g.isOpen);
    }

    closeAllGates(silent = false) {
      this.gates.forEach((_, idx) => this.setGateOpen(idx, false, silent));
    }

    openAllGates(silent = false) {
      this.gates.forEach((_, idx) => this.setGateOpen(idx, true, silent));
    }

    setGateHover(index) {
      this.gates.forEach((g, idx) => {
        const h = idx === index;
        if (g.hovered !== h) {
          g.hovered = h;
          g.knobMat.emissiveIntensity = h ? 0.65 : 0.18;
          g.knob.scale.setScalar(h ? 1.18 : 1.0);
        }
      });
    }

    fillChamber(index, targetRatio = 1.0) {
      const ch = this.chambers[index];
      if (!ch) return;
      this.faucetActive = true;
      this.faucetChamber = index;
      this.faucetTargetRatio = Math.max(0, Math.min(1, targetRatio));
      this.pourGroup.visible = true;
    }

    emptyAll() {
      this.faucetActive = false;
      this.pourGroup.visible = false;
      this.chambers.forEach((c, i) => {
        c.area = 0;
        this.waveEnergy[i] = 0;
      });
      this.overflowBlocked = false;
      if (this.onStateChange) this.onStateChange();
    }

    setTargetRotation(rotZRad) {
      this.targetRotZ = rotZRad;
    }

    rotateBy(deltaRad) {
      this.targetRotZ += deltaRad;
    }

    triggerShake(intensity = 1.0, duration = 0.85) {
      this.shakeTime = 0;
      this.shakeDuration = duration;
      this.shakeAmp = 0.16 * intensity;
      this.sloshVel += (Math.random() > 0.5 ? 1 : -1) * 2.8 * intensity;
      for (let i = 0; i < 4; i++) {
        if (this.chambers[i].area > 0.02) {
          this.waveEnergy[i] = Math.max(this.waveEnergy[i], 1.0 * intensity);
        }
      }
      if (this.soundFX && this.chambers.some((c) => c.area > 0.05)) {
        this.soundFX.playSlosh();
      }
    }

    // Helper: cleanly finish draining any remaining drops across a gate (used if user steps rapidly)
    finishTransfer(fromIdx, toIdx) {
      const cA = this.chambers[fromIdx];
      const cB = this.chambers[toIdx];
      if (!cA || !cB || cA.area <= 0) return;
      const capLeft = cB.maxArea - cB.area;
      const move = Math.min(cA.area, capLeft);
      cA.area -= move;
      cB.area += move;
      if (cA.area < 0.005) cA.area = 0;
    }

    // Main physics & animation step
    update(dt, elapsed) {
      const safeDt = Math.min(0.08, Math.max(0.001, dt));

      // 1. Smoothly rotate upright bottle + lively physical shake
      let shakeRot = 0;
      let shakeX = 0;
      if (this.shakeDuration > 0 && this.shakeTime < this.shakeDuration) {
        this.shakeTime += safeDt;
        const p = this.shakeTime / this.shakeDuration;
        const env = Math.sin(Math.PI * Math.min(1, p)) * Math.exp(-p * 1.4);
        shakeRot = Math.sin(this.shakeTime * 28.0) * this.shakeAmp * env;
        shakeX = Math.sin(this.shakeTime * 28.0) * 0.14 * env;
      }

      const alpha = 1 - Math.exp(-7.5 * safeDt);
      this.rotZ += (this.targetRotZ - this.rotZ) * alpha;
      const totalRotZ = this.rotZ + shakeRot;
      this.bottleGroup.rotation.z = totalRotZ;
      this.bottleGroup.position.x = shakeX;

      // Angular velocity excites sloshing waves!
      const angVel = (totalRotZ - this.prevRotZ) / safeDt;
      this.prevRotZ = totalRotZ;
      this.sloshVel += (-26.0 * this.sloshAngle - 3.6 * this.sloshVel - angVel * 0.65) * safeDt;
      this.sloshAngle += this.sloshVel * safeDt;
      this.sloshAngle = Math.max(-0.42, Math.min(0.42, this.sloshAngle));

      // World-UP unit vector in bottle's local (x, y) coordinates:
      // Pure gravity (for hydrostatic transfer) vs. sloshed visual surface normal
      const gxUp = Math.sin(totalRotZ);
      const gyUp = Math.cos(totalRotZ);
      const visRot = totalRotZ + this.sloshAngle;
      const vxUp = Math.sin(visRot);
      const vyUp = Math.cos(visRot);

      // 2. Animate mechanical sliding twin pocket doors
      this.gates.forEach((g) => {
        const target = g.isOpen ? 1 : 0;
        g.openProgress += (target - g.openProgress) * (1 - Math.exp(-13 * safeDt));
        if (Math.abs(target - g.openProgress) < 0.002) g.openProgress = target;

        // Twin leaves retract smoothly into left & right frames, opening a wide clear passage!
        const scaleX = Math.max(0.06, 1 - g.openProgress * 0.94);
        const shift = g.halfGate * (0.5 + 0.5 * g.openProgress * 0.92);
        g.leftLeaf.scale.x = scaleX;
        g.rightLeaf.scale.x = scaleX;
        g.leftLeaf.position.x = -shift;
        g.rightLeaf.position.x = shift;
        g.leftLeaf.visible = g.openProgress < 0.96;
        g.rightLeaf.visible = g.openProgress < 0.96;
      });

      // 3. Faucet filling animation
      let audioFlow = 0;
      if (this.faucetActive) {
        const ch = this.chambers[this.faucetChamber];
        const targetA = ch.maxArea * this.faucetTargetRatio;
        if (ch.area < targetA - 0.005) {
          const fillSpeed = ch.maxArea * 0.85; // ~1.18s fill
          ch.area = Math.min(targetA, ch.area + fillSpeed * safeDt);
          this.waveEnergy[this.faucetChamber] = 0.85;
          audioFlow = Math.max(audioFlow, 0.78);

          // Position pour spout straight above the chamber's world X
          const c = ch.centroid;
          const wx = c.x * Math.cos(totalRotZ) - c.y * Math.sin(totalRotZ);
          const waterWorldY = ch.solveSurfaceLevel(gxUp, gyUp);
          const spoutY = R_OUT + 0.65;
          this.pourGroup.position.set(wx, spoutY, 0);
          const jetH = Math.max(0.4, spoutY - waterWorldY);
          this.pourJet.scale.y = jetH;
          this.pourJet.position.y = -jetH / 2;
          this.pourJet.scale.x = 0.92 + 0.12 * Math.sin(elapsed * 28);

          if (Math.random() < 0.6) {
            this._spawnWorldDrop(
              wx + (Math.random() - 0.5) * 0.18,
              waterWorldY + 0.08,
              (Math.random() - 0.5) * 1.4,
              0.8 + Math.random() * 0.9
            );
          }
        } else {
          ch.area = targetA;
          this.faucetActive = false;
          this.pourGroup.visible = false;
          if (this.faucetTargetRatio >= 0.98 && this.soundFX) {
            this.soundFX.playFullChime();
          }
          if (this.onStateChange) this.onStateChange();
        }
      }

      // 4. Exact Gravity-Driven Water Transfer Through Open Gates!
      // First update exact surface levels along true gravity (gxUp, gyUp)
      for (let i = 0; i < 4; i++) {
        this.chambers[i].solveSurfaceLevel(gxUp, gyUp);
      }

      this.overflowBlocked = false;
      this.gates.forEach((g) => {
        g.flowRate = 0;
        if (g.openProgress < 0.25) {
          g.streamMesh.visible = false;
          return;
        }

        const cA = this.chambers[g.chamberA];
        const cB = this.chambers[g.chamberB];

        // Lowest world height along the open gate opening
        const hStart = g.pStart.x * gxUp + g.pStart.y * gyUp;
        const hEnd = g.pEnd.x * gxUp + g.pEnd.y * gyUp;
        const gateLow = Math.min(hStart, hEnd);

        // Effective hydrostatic head of each side relative to the gate opening
        const headA = cA.area > 0.002 ? Math.max(cA.waterLevelH, gateLow) : gateLow;
        const headB = cB.area > 0.002 ? Math.max(cB.waterLevelH, gateLow) : gateLow;

        // Also check if gravity directly pulls from A into B across a horizontal-ish gate
        // Downward gravity in local coords is (-gxUp, -gyUp)
        const gravAtoB = -gxUp * g.normalAtoB.x - gyUp * g.normalAtoB.y;
        const effectiveDiff = (headA - headB) + (cA.area > 0.002 && gravAtoB > 0.25 ? gravAtoB * 0.5 : 0)
          - (cB.area > 0.002 && gravAtoB < -0.25 ? -gravAtoB * 0.5 : 0);

        let flow = 0;
        if (effectiveDiff > 0.02 && cA.area > 0.001 && (cA.waterLevelH > gateLow + 0.01 || gravAtoB > 0.25)) {
          const capLeft = cB.maxArea - cB.area;
          if (capLeft <= 0.004) {
            this.overflowBlocked = true;
          } else {
            const minPour = gravAtoB > 0.35 ? 8.2 : 3.2;
            const rate = Math.min(11.0, Math.max(minPour, effectiveDiff * 6.5)) * g.openProgress;
            const dA = Math.min(cA.area, capLeft, rate * safeDt);
            cA.area -= dA;
            cB.area += dA;
            if (cA.area < 0.16 && gravAtoB > 0.3) {
              const last = Math.min(cA.area, cB.maxArea - cB.area);
              cA.area -= last;
              cB.area += last;
            }
            flow = dA / safeDt;
            this.waveEnergy[g.chamberB] = Math.max(this.waveEnergy[g.chamberB], 0.85);
          }
        } else if (effectiveDiff < -0.02 && cB.area > 0.001 && (cB.waterLevelH > gateLow + 0.01 || gravAtoB < -0.25)) {
          const capLeft = cA.maxArea - cA.area;
          if (capLeft <= 0.004) {
            this.overflowBlocked = true;
          } else {
            const minPour = gravAtoB < -0.35 ? 8.2 : 3.2;
            const rate = Math.min(11.0, Math.max(minPour, -effectiveDiff * 6.5)) * g.openProgress;
            const dA = Math.min(cB.area, capLeft, rate * safeDt);
            cB.area -= dA;
            cA.area += dA;
            if (cB.area < 0.16 && gravAtoB < -0.3) {
              const last = Math.min(cB.area, cA.maxArea - cA.area);
              cB.area -= last;
              cA.area += last;
            }
            flow = -(dA / safeDt);
            this.waveEnergy[g.chamberA] = Math.max(this.waveEnergy[g.chamberA], 0.85);
          }
        }

        g.flowRate = flow;
        const absFlow = Math.abs(flow);
        if (absFlow > 0.15) {
          g.streamMesh.visible = true;
          const dirSign = flow > 0 ? 1 : -1;
          // Offset stream slightly into the receiving side of the gate!
          const intensity = Math.min(1, absFlow / 4.0);
          g.streamMesh.scale.set(0.45 + intensity * 0.55, 0.5 + intensity * 0.9, 1);
          // Position stream ribbon directly into the receiving chamber side of the open gate
          g.streamMesh.position.y = dirSign * g.localNormalYSign * 0.42;
          g.streamMesh.material.opacity = 0.55 + intensity * 0.32;
          audioFlow = Math.max(audioFlow, intensity * 0.85);

          // Spawn sparkling splash droplets in world space
          if (Math.random() < 0.55) {
            const wx = g.center.x * Math.cos(totalRotZ) - g.center.y * Math.sin(totalRotZ);
            const wy = g.center.x * Math.sin(totalRotZ) + g.center.y * Math.cos(totalRotZ);
            this._spawnWorldDrop(
              wx + (Math.random() - 0.5) * 0.45,
              wy - 0.15,
              (Math.random() - 0.5) * 1.1,
              -1.4 - Math.random() * 1.2
            );
          }
        } else {
          g.streamMesh.visible = false;
        }
      });

      // 5. Update 3D extruded water geometry for all 4 chambers
      for (let i = 0; i < 4; i++) {
        this.waveEnergy[i] *= Math.exp(-2.6 * safeDt);
        this.chambers[i].updateMesh(vxUp, vyUp, elapsed, this.waveEnergy[i]);
      }

      // 6. Update splash droplets
      const dPos = this.droplets.geometry.attributes.position.array;
      for (let i = 0; i < this._drops.length; i++) {
        const d = this._drops[i];
        if (d.active) {
          d.life += safeDt;
          if (d.life >= d.maxLife) {
            d.active = false;
            dPos[i * 3 + 1] = -20;
          } else {
            d.vy -= 7.5 * safeDt;
            d.x += d.vx * safeDt;
            d.y += d.vy * safeDt;
            dPos[i * 3] = d.x;
            dPos[i * 3 + 1] = d.y;
            dPos[i * 3 + 2] = d.z;
          }
        }
      }
      this.droplets.geometry.attributes.position.needsUpdate = true;

      return audioFlow;
    }
  }

  global.UprightFractionBottle = UprightFractionBottle;
})(window);
