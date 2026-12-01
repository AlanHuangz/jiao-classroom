// Diverse Equal-Area Rectangle Cuts (1/2 ~ 1/10) x Measuring-Beaker Water Pouring Proof!
// Every fraction from 1/2 to 1/10 has 3-4 genuinely different, mathematically exact equal-area cuts:
// vertical strips, horizontal strips, grids, diagonal triangles, and T-cut / mixed equal-area layouts!
(function (global) {
  'use strict';

  const soundFX = new global.SoundFX();

  const W = 240;
  const H = 138;

  // --- Exact Polygon Generators (all inside [0, W] x [0, H]) ---
  function rectPoly(x, y, w, h) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
  }

  function makeVerticalStrips(n) {
    const pieces = [];
    const pw = W / n;
    for (let i = 0; i < n; i++) {
      pieces.push(rectPoly(i * pw, 0, pw, H));
    }
    return pieces;
  }

  function makeHorizontalStrips(n) {
    const pieces = [];
    const ph = H / n;
    for (let i = 0; i < n; i++) {
      pieces.push(rectPoly(0, i * ph, W, ph));
    }
    return pieces;
  }

  function makeGrid(cols, rows) {
    const pieces = [];
    const pw = W / cols;
    const ph = H / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pieces.push(rectPoly(c * pw, r * ph, pw, ph));
      }
    }
    return pieces;
  }

  // Exact Equal-Area Cut Catalog for EVERY fraction from 1/2 to 1/10!
  // Each cut returns an array of exact polygons whose areas are ALL strictly (W*H)/n!
  const CUT_CATALOG = {
    2: [
      { id: 'v', name: '直切 2 份', defaultIdx: 0, pieces: () => makeVerticalStrips(2) },
      { id: 'h', name: '橫切 2 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(2) },
      {
        id: 'diag',
        name: '斜對角切',
        defaultIdx: 0,
        pieces: () => [
          [[0, 0], [W, 0], [0, H]],
          [[W, 0], [W, H], [0, H]],
        ],
      },
    ],
    3: [
      { id: 'v', name: '直切 3 份', defaultIdx: 1, pieces: () => makeVerticalStrips(3) },
      { id: 'h', name: '橫切 3 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(3) },
      {
        // Left vertical 1/3 + Right 2/3 split horizontally into two wide 1/3s!
        id: 'tcut',
        name: '特別 T 字切',
        defaultIdx: 1, // select the wide horizontal 1/3 by default for max contrast!
        pieces: () => [
          rectPoly(0, 0, W / 3, H),
          rectPoly(W / 3, 0, (2 * W) / 3, H / 2),
          rectPoly(W / 3, H / 2, (2 * W) / 3, H / 2),
        ],
      },
    ],
    4: [
      { id: 'v', name: '直切 4 份', defaultIdx: 0, pieces: () => makeVerticalStrips(4) },
      { id: 'h', name: '橫切 4 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(4) },
      { id: 'grid', name: '田字 2×2 切', defaultIdx: 0, pieces: () => makeGrid(2, 2) },
      {
        // Both diagonals: Top/Bottom wide triangles AND Left/Right tall triangles ALL have exact area WH/4!
        id: 'xdiag',
        name: '叉叉斜切',
        defaultIdx: 0,
        pieces: () => [
          [[0, 0], [W, 0], [W / 2, H / 2]],
          [[W, 0], [W, H], [W / 2, H / 2]],
          [[W, H], [0, H], [W / 2, H / 2]],
          [[0, H], [0, 0], [W / 2, H / 2]],
        ],
      },
    ],
    5: [
      { id: 'v', name: '直切 5 份', defaultIdx: 0, pieces: () => makeVerticalStrips(5) },
      { id: 'h', name: '橫切 5 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(5) },
      {
        // Left 1/5 vertical strip + Right 4/5 cut in 2x2 grid (each = (2W/5)*(H/2) = WH/5!)
        id: 'mix5',
        name: '特別混切',
        defaultIdx: 1,
        pieces: () => {
          const x0 = W / 5;
          const rw = (2 * W) / 5;
          const rh = H / 2;
          return [
            rectPoly(0, 0, x0, H),
            rectPoly(x0, 0, rw, rh),
            rectPoly(x0 + rw, 0, rw, rh),
            rectPoly(x0, rh, rw, rh),
            rectPoly(x0 + rw, rh, rw, rh),
          ];
        },
      },
    ],
    6: [
      { id: 'v', name: '直切 6 份', defaultIdx: 0, pieces: () => makeVerticalStrips(6) },
      { id: 'h', name: '橫切 6 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(6) },
      { id: 'g32', name: '3×2 格子切', defaultIdx: 4, pieces: () => makeGrid(3, 2) },
      {
        // 3 vertical strips each split diagonally into 2 right triangles -> 6 triangles of exact area WH/6!
        id: 'tri6',
        name: '直條斜切',
        defaultIdx: 0,
        pieces: () => {
          const out = [];
          const pw = W / 3;
          for (let i = 0; i < 3; i++) {
            const x = i * pw;
            out.push([[x, 0], [x + pw, 0], [x, H]]);
            out.push([[x + pw, 0], [x + pw, H], [x, H]]);
          }
          return out;
        },
      },
    ],
    7: [
      { id: 'v', name: '直切 7 份', defaultIdx: 0, pieces: () => makeVerticalStrips(7) },
      { id: 'h', name: '橫切 7 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(7) },
      {
        // Left 1/7 vertical strip + Right 6/7 cut in 3x2 grid (each = (2W/7)*(H/2) = WH/7!)
        id: 'mix7',
        name: '特別混切',
        defaultIdx: 1,
        pieces: () => {
          const x0 = W / 7;
          const rw = (2 * W) / 7;
          const rh = H / 2;
          const out = [rectPoly(0, 0, x0, H)];
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 3; c++) {
              out.push(rectPoly(x0 + c * rw, r * rh, rw, rh));
            }
          }
          return out;
        },
      },
    ],
    8: [
      { id: 'v', name: '直切 8 份', defaultIdx: 0, pieces: () => makeVerticalStrips(8) },
      { id: 'h', name: '橫切 8 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(8) },
      { id: 'g42', name: '4×2 格子切', defaultIdx: 5, pieces: () => makeGrid(4, 2) },
      {
        // 2x2 grid with each quadrant diagonally split -> 8 identical triangles of exact area WH/8!
        id: 'tri8',
        name: '田字斜切',
        defaultIdx: 0,
        pieces: () => {
          const out = [];
          const pw = W / 2;
          const ph = H / 2;
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 2; c++) {
              const x = c * pw;
              const y = r * ph;
              out.push([[x, y], [x + pw, y], [x, y + ph]]);
              out.push([[x + pw, y], [x + pw, y + ph], [x, y + ph]]);
            }
          }
          return out;
        },
      },
    ],
    9: [
      { id: 'v', name: '直切 9 份', defaultIdx: 0, pieces: () => makeVerticalStrips(9) },
      { id: 'h', name: '橫切 9 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(9) },
      { id: 'g33', name: '九宮格 3×3', defaultIdx: 4, pieces: () => makeGrid(3, 3) },
    ],
    10: [
      { id: 'v', name: '直切 10 份', defaultIdx: 0, pieces: () => makeVerticalStrips(10) },
      { id: 'h', name: '橫切 10 份', defaultIdx: 0, pieces: () => makeHorizontalStrips(10) },
      { id: 'g52', name: '5×2 格子切', defaultIdx: 0, pieces: () => makeGrid(5, 2) },
      { id: 'g25', name: '2×5 格子切', defaultIdx: 0, pieces: () => makeGrid(2, 5) },
    ],
  };

  // --- DOM Refs ---
  const sharedFracBar = document.getElementById('shared-frac-bar');
  const sharedFracPills = document.getElementById('shared-frac-pills');
  const storyBanner = document.getElementById('story-banner');
  const storyPill = document.getElementById('story-pill');
  const storyText = document.getElementById('story-text');
  const btnSound = document.getElementById('btn-sound');

  const btnPourMain = document.getElementById('btn-pour-compare');
  const btnFillOnly = document.getElementById('btn-fill-only');
  const btnResetWater = document.getElementById('btn-reset-water');

  const verdictCard = document.getElementById('verdict-card');
  const verdictSymbol = document.getElementById('verdict-symbol');
  const verdictTitle = document.getElementById('verdict-title');
  const verdictDesc = document.getElementById('verdict-desc');
  const globalLevelGuide = document.getElementById('global-level-guide');

  const sides = {
    left: {
      n: 3,
      cutIndex: 0, // 直切 3 份
      pieceIndex: 1,
      waterFill: 0, // 0..1 inside the chosen piece
      beakerFill: 0, // 0..1 fraction of whole rectangle (e.g. 1/3)
      fracTag: document.getElementById('left-frac-tag'),
      selectEl: document.getElementById('sel-left-n'),
      cutPillsEl: document.getElementById('left-cut-pills'),
      rectWrap: document.getElementById('left-rect-wrap'),
      streamEl: document.getElementById('left-stream'),
      dropBadge: document.getElementById('left-drop-badge'),
      beakerWater: document.getElementById('left-beaker-water'),
      beakerLevel: document.getElementById('left-level-line'),
      beakerLabel: document.getElementById('left-beaker-label'),
      beakerGlass: document.getElementById('beaker-left'),
    },
    right: {
      n: 3,
      cutIndex: 2, // 特別 T 字切 (or 橫切!)
      pieceIndex: 1,
      waterFill: 0,
      beakerFill: 0,
      fracTag: document.getElementById('right-frac-tag'),
      selectEl: document.getElementById('sel-right-n'),
      cutPillsEl: document.getElementById('right-cut-pills'),
      rectWrap: document.getElementById('right-rect-wrap'),
      streamEl: document.getElementById('right-stream'),
      dropBadge: document.getElementById('right-drop-badge'),
      beakerWater: document.getElementById('right-beaker-water'),
      beakerLevel: document.getElementById('right-level-line'),
      beakerLabel: document.getElementById('right-beaker-label'),
      beakerGlass: document.getElementById('beaker-right'),
    },
  };

  let appMode = 'same'; // 'same' | 'diff'
  let sharedN = 3;
  let animTimers = [];
  let isPouring = false;

  function setStory(pill, text, tone = 'info') {
    storyPill.textContent = pill;
    storyText.textContent = text;
    storyBanner.classList.remove('tone-success', 'tone-warn');
    if (tone === 'success') storyBanner.classList.add('tone-success');
    if (tone === 'warn') storyBanner.classList.add('tone-warn');
  }

  function clearAnimTimers() {
    animTimers.forEach((id) => clearTimeout(id));
    animTimers = [];
    isPouring = false;
    btnPourMain.disabled = false;
    soundFX.setFlowIntensity(0);
    sides.left.streamEl.classList.remove('flowing');
    sides.right.streamEl.classList.remove('flowing');
    sides.left.rectWrap.classList.remove('tilting-left');
    sides.right.rectWrap.classList.remove('tilting-right');
    sides.left.beakerWater.classList.remove('sloshing');
    sides.right.beakerWater.classList.remove('sloshing');
  }

  // --- Helper: Polygon Bounds & Centroid ---
  function polyBounds(pts) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let cx = 0, cy = 0;
    pts.forEach(([x, y]) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cx += x;
      cy += y;
    });
    return {
      minX, maxX, minY, maxY,
      w: maxX - minX,
      h: maxY - minY,
      cx: cx / pts.length,
      cy: cy / pts.length,
    };
  }

  function polyPointsAttr(pts) {
    return pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  }

  // Render SVG Rectangle for a side ('left' | 'right') with animated clipPath water inside the selected piece!
  function renderSideSVG(sideKey) {
    const s = sides[sideKey];
    const cuts = CUT_CATALOG[s.n];
    const cutDef = cuts[s.cutIndex] || cuts[0];
    const polys = cutDef.pieces();
    if (s.pieceIndex >= polys.length) s.pieceIndex = 0;

    const selPoly = polys[s.pieceIndex];
    const b = polyBounds(selPoly);
    const clipId = `clip-${sideKey}`;
    const waterH = b.h * s.waterFill;
    const waterY = b.maxY - waterH;

    // Build SVG markup
    let polyEls = '';
    polys.forEach((pts, idx) => {
      const isSel = idx === s.pieceIndex;
      polyEls += `<polygon
        class="rect-poly ${isSel ? 'selected-piece' : ''}"
        data-side="${sideKey}"
        data-idx="${idx}"
        points="${polyPointsAttr(pts)}"
        fill="${isSel ? '#e4f5cb' : '#fffdf7'}"
        stroke="#334155"
        stroke-width="${isSel ? '2.4' : '1.8'}"
      />`;
    });

    // Selected piece animated blue water clipped strictly to the exact polygon (works for triangles & T-cuts!)
    const waterRect =
      s.waterFill > 0.01
        ? `<g clip-path="url(#${clipId})">
            <rect
              id="svg-water-${sideKey}"
              x="${b.minX - 2}"
              y="${waterY.toFixed(2)}"
              width="${b.w + 4}"
              height="${waterH.toFixed(2)}"
              fill="url(#waterGrad-${sideKey})"
            />
            <line
              x1="${b.minX - 2}" y1="${waterY.toFixed(2)}"
              x2="${b.maxX + 2}" y2="${waterY.toFixed(2)}"
              stroke="#e0f2fe" stroke-width="2.5"
            />
          </g>`
        : '';

    // Highlight border around the selected piece + crisp fraction label at centroid
    const selBorder = `<polygon
      points="${polyPointsAttr(selPoly)}"
      fill="none"
      stroke="${s.waterFill > 0.05 ? '#0284c7' : '#4d7c0f'}"
      stroke-width="3.6"
      pointer-events="none"
    />`;

    const labelFontSize = Math.min(18, Math.max(11, Math.min(b.w, b.h) * 0.44));
    const labelBadge = `<g pointer-events="none">
      <rect
        x="${(b.cx - 17).toFixed(1)}" y="${(b.cy - 10).toFixed(1)}"
        width="34" height="20" rx="6"
        fill="rgba(255,255,255,0.88)"
      />
      <text
        x="${b.cx.toFixed(1)}" y="${(b.cy + 4.5).toFixed(1)}"
        text-anchor="middle"
        font-size="${labelFontSize.toFixed(0)}"
        font-weight="900"
        fill="#0f172a"
      >1/${s.n}</text>
    </g>`;

    s.rectWrap.innerHTML = `
      <svg viewBox="-3 -3 ${W + 6} ${H + 6}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="${clipId}">
            <polygon points="${polyPointsAttr(selPoly)}" />
          </clipPath>
          <linearGradient id="waterGrad-${sideKey}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.92" />
            <stop offset="100%" stop-color="#0284c7" stop-opacity="0.96" />
          </linearGradient>
        </defs>
        <!-- Crisp outer glass rectangle frame -->
        <rect x="0" y="0" width="${W}" height="${H}" rx="4" fill="#ffffff" stroke="#1e293b" stroke-width="4" />
        ${polyEls}
        ${waterRect}
        ${selBorder}
        ${labelBadge}
      </svg>
    `;

    // Bind clicking any piece inside the rectangle to select that piece!
    s.rectWrap.querySelectorAll('.rect-poly').forEach((polyEl) => {
      polyEl.addEventListener('click', () => {
        if (isPouring) return;
        const idx = Number(polyEl.dataset.idx);
        s.pieceIndex = idx;
        soundFX.playPop(idx);
        resetWaterVisuals(false);
        renderSideSVG(sideKey);
        setStory(
          '切換取出的那 1 塊！',
          `你改選了「${cutDef.name}」裡面的第 ${idx + 1} 塊（1/${s.n}）！按「🫗 裝水倒進量杯！」看看水量是不是一樣！`
        );
      });
    });

    // Update text labels
    s.fracTag.textContent = `1/${s.n}`;
    s.dropBadge.textContent = `${cutDef.name}的 1/${s.n}`;
  }

  function renderCutPills(sideKey) {
    const s = sides[sideKey];
    const cuts = CUT_CATALOG[s.n];
    if (s.cutIndex >= cuts.length) s.cutIndex = 0;

    s.cutPillsEl.innerHTML = '';
    cuts.forEach((cut, idx) => {
      const btn = document.createElement('button');
      btn.className = 'cut-pill' + (idx === s.cutIndex ? ' active' : '');
      btn.textContent = cut.name;
      btn.addEventListener('click', () => {
        clearAnimTimers();
        s.cutIndex = idx;
        s.pieceIndex = cut.defaultIdx;
        soundFX.playSlice();
        resetWaterVisuals(false);
        renderCutPills(sideKey);
        renderSideSVG(sideKey);
        setStory(
          '換一種切法！',
          `換成「${cut.name}」了！形狀變不一樣了對吧？按下「🫗 裝水倒進量杯！」驗證看看水量一不一樣！`
        );
      });
      s.cutPillsEl.appendChild(btn);
    });
  }

  // Convert fraction 1/n into true-proportional beaker height % (1/2 -> 88% full!)
  function beakerHeightPct(n) {
    // Strictly proportional: height = (1/n) / (1/2) * 88 = 176 / n
    return Math.min(92, (176 / n));
  }

  function resetWaterVisuals(updateCaption = true) {
    clearAnimTimers();
    ['left', 'right'].forEach((k) => {
      const s = sides[k];
      s.waterFill = 0;
      s.beakerFill = 0;
      s.beakerWater.style.height = '0%';
      s.beakerLevel.classList.add('hidden');
      s.beakerLabel.textContent = `量杯 ${k === 'left' ? 'A' : 'B'}（空的）`;
      renderSideSVG(k);
    });
    globalLevelGuide.classList.add('hidden');
    verdictCard.className = 'verdict-card';
    verdictSymbol.textContent = '？';
    verdictTitle.textContent = '猜猜看誰裝的水多？';
    verdictDesc.textContent = '形狀長得不一樣，倒進一模一樣的量杯就知道！';

    if (updateCaption) {
      setStory(
        '已倒空量杯',
        '量杯已經倒空囉！可以換別的分數或別的切法，再按「🫗 裝水倒進量杯！」做實驗！'
      );
    }
  }

  // Smoothly animate filling water inside the chosen piece polygons (Step 1)
  function animateFillPieces(onDone) {
    const start = performance.now();
    const duration = 680;
    soundFX.setFlowIntensity(0.7);

    function step(now) {
      const p = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - p, 2);
      sides.left.waterFill = ease;
      sides.right.waterFill = ease;
      renderSideSVG('left');
      renderSideSVG('right');
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        soundFX.setFlowIntensity(0);
        soundFX.playSnap();
        if (onDone) onDone();
      }
    }
    requestAnimationFrame(step);
  }

  // Smoothly animate draining water from both pieces into the two identical measuring beakers!
  function runPourExperiment() {
    clearAnimTimers();
    isPouring = true;
    btnPourMain.disabled = true;

    // Clear beakers first
    ['left', 'right'].forEach((k) => {
      sides[k].beakerWater.style.height = '0%';
      sides[k].beakerLevel.classList.add('hidden');
    });
    globalLevelGuide.classList.add('hidden');
    verdictCard.className = 'verdict-card';
    verdictSymbol.textContent = '…';
    verdictTitle.textContent = '正在裝水倒出來…';
    verdictDesc.textContent = '注意看兩個量杯的水位高度！';

    const leftCut = CUT_CATALOG[sides.left.n][sides.left.cutIndex].name;
    const rightCut = CUT_CATALOG[sides.right.n][sides.right.cutIndex].name;

    setStory(
      '💧 步驟 1：把取出的 1 份裝滿水',
      `先把左邊（${leftCut}的 1/${sides.left.n}）和右邊（${rightCut}的 1/${sides.right.n}）各自裝滿藍色的水！`
    );

    const startPourPhase = () => {
      setStory(
        '🫗 步驟 2：倒進一模一樣的透明量杯！',
        '把兩塊裝滿的水全部倒進下方相同的量杯裡，看看水位會停在哪裡！'
      );

      sides.left.rectWrap.classList.add('tilting-left');
      sides.right.rectWrap.classList.add('tilting-right');
      sides.left.streamEl.classList.add('flowing');
      sides.right.streamEl.classList.add('flowing');
      sides.left.beakerWater.classList.add('sloshing');
      sides.right.beakerWater.classList.add('sloshing');
      soundFX.setFlowIntensity(0.88);

      const hLeft = beakerHeightPct(sides.left.n);
      const hRight = beakerHeightPct(sides.right.n);
      sides.left.beakerWater.style.height = `${hLeft.toFixed(2)}%`;
      sides.right.beakerWater.style.height = `${hRight.toFixed(2)}%`;

      // Drain piece polygon water over 950ms in sync with beaker rising!
      const drainStart = performance.now();
      const drainDur = 950;
      function drainStep(now) {
        const p = Math.min(1, (now - drainStart) / drainDur);
        sides.left.waterFill = 1 - p;
        sides.right.waterFill = 1 - p;
        renderSideSVG('left');
        renderSideSVG('right');
        if (p < 1) {
          requestAnimationFrame(drainStep);
        }
      }
      requestAnimationFrame(drainStep);

      // Finish pouring & reveal horizontal comparison line + verdict!
      const finishT = setTimeout(() => {
        sides.left.streamEl.classList.remove('flowing');
        sides.right.streamEl.classList.remove('flowing');
        sides.left.rectWrap.classList.remove('tilting-left');
        sides.right.rectWrap.classList.remove('tilting-right');
        soundFX.setFlowIntensity(0);

        const sloshStop = setTimeout(() => {
          sides.left.beakerWater.classList.remove('sloshing');
          sides.right.beakerWater.classList.remove('sloshing');
        }, 550);
        animTimers.push(sloshStop);

        // Position individual level markers on each beaker
        const isEqual = sides.left.n === sides.right.n;
        sides.left.beakerLevel.style.bottom = `${hLeft.toFixed(2)}%`;
        sides.right.beakerLevel.style.bottom = `${hRight.toFixed(2)}%`;
        sides.left.beakerLevel.classList.toggle('equal-marker', isEqual);
        sides.right.beakerLevel.classList.toggle('equal-marker', isEqual);
        sides.left.beakerLevel.classList.remove('hidden');
        sides.right.beakerLevel.classList.remove('hidden');

        sides.left.beakerLabel.textContent = `量杯 A（1/${sides.left.n} 的水量）`;
        sides.right.beakerLabel.textContent = `量杯 B（1/${sides.right.n} 的水量）`;

        // If equal, draw the dramatic green horizontal line straight across BOTH beakers!
        if (isEqual) {
          positionGlobalEqualLine(hLeft);
          verdictCard.className = 'verdict-card is-equal';
          verdictSymbol.textContent = '＝';
          verdictTitle.textContent = '水量一模一樣多！';
          verdictDesc.textContent = `雖然切法與形狀不同，但兩塊都是同一個長方形的 1/${sides.left.n}，所以一樣大！`;
          soundFX.playFullChime();
          setStory(
            '✨ 神奇發現：水量完全一樣高！',
            `不管怎麼切（${leftCut} vs ${rightCut}），只要是同一個長方形平分的 1/${sides.left.n}，倒出來的水量完全一樣多 → 面積一樣大！`,
            'success'
          );
        } else {
          const leftBigger = sides.left.n < sides.right.n;
          verdictCard.className = 'verdict-card is-diff';
          verdictSymbol.textContent = leftBigger ? '＞' : '＜';
          verdictTitle.textContent = leftBigger ? '左邊水量比較多！' : '右邊水量比較多！';
          verdictDesc.textContent = `1/${sides.left.n} ${leftBigger ? '>' : '<'} 1/${sides.right.n}！切越多份（分母越大），每一份裝到的水就越少！`;
          soundFX.playFullChime();
          setStory(
            `水位差超明顯！1/${sides.left.n} ${leftBigger ? '>' : '<'} 1/${sides.right.n}`,
            `一看量杯就知道：${leftBigger ? `1/${sides.left.n}` : `1/${sides.right.n}`} 的水位比較高！切越細、分母越大，每一塊就越小！`,
            'warn'
          );
        }

        isPouring = false;
        btnPourMain.disabled = false;
      }, 1050);
      animTimers.push(finishT);
    };

    // If pieces aren't filled yet, fill them first then pause briefly so kids see the shapes full of water!
    if (sides.left.waterFill < 0.95 || sides.right.waterFill < 0.95) {
      animateFillPieces(() => {
        const pauseT = setTimeout(startPourPhase, 360);
        animTimers.push(pauseT);
      });
    } else {
      startPourPhase();
    }
  }

  function positionGlobalEqualLine(heightPct) {
    const stageRect = document.querySelector('.lab-stage').getBoundingClientRect();
    const beakerRect = sides.left.beakerGlass.getBoundingClientRect();
    const innerH = beakerRect.height - 6;
    const waterTopY = beakerRect.bottom - 3 - (innerH * heightPct) / 100;
    const relTop = waterTopY - stageRect.top;
    globalLevelGuide.style.top = `${relTop.toFixed(1)}px`;
    globalLevelGuide.classList.remove('hidden');
  }

  // --- Shared Fraction Ribbon (1/2 ~ 1/10) ---
  function initFractionControls() {
    sharedFracPills.innerHTML = '';
    sides.left.selectEl.innerHTML = '';
    sides.right.selectEl.innerHTML = '';

    for (let n = 2; n <= 10; n++) {
      // Ribbon pill
      const pill = document.createElement('button');
      pill.className = 'frac-pill-btn' + (n === sharedN ? ' active' : '');
      pill.dataset.n = String(n);
      pill.textContent = `1/${n}`;
      pill.addEventListener('click', () => selectSharedFraction(n));
      sharedFracPills.appendChild(pill);

      // Dropdown options for 'diff' mode
      [sides.left.selectEl, sides.right.selectEl].forEach((sel) => {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = `平分 ${n} 份（1/${n}）`;
        sel.appendChild(opt);
      });
    }

    sides.left.selectEl.value = String(sides.left.n);
    sides.right.selectEl.value = String(sides.right.n);

    sides.left.selectEl.addEventListener('change', () => {
      sides.left.n = Number(sides.left.selectEl.value);
      sides.left.cutIndex = 0;
      sides.left.pieceIndex = CUT_CATALOG[sides.left.n][0].defaultIdx;
      soundFX.playSlice();
      resetWaterVisuals(false);
      renderCutPills('left');
      renderSideSVG('left');
    });

    sides.right.selectEl.addEventListener('change', () => {
      sides.right.n = Number(sides.right.selectEl.value);
      const cuts = CUT_CATALOG[sides.right.n];
      sides.right.cutIndex = cuts.length > 2 ? 2 : 1;
      sides.right.pieceIndex = cuts[sides.right.cutIndex].defaultIdx;
      soundFX.playSlice();
      resetWaterVisuals(false);
      renderCutPills('right');
      renderSideSVG('right');
    });
  }

  function selectSharedFraction(n) {
    sharedN = n;
    document.querySelectorAll('.frac-pill-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.n) === n);
    });

    const cuts = CUT_CATALOG[n];
    sides.left.n = n;
    sides.right.n = n;
    // Automatically pick TWO DIFFERENT cut styles so kids immediately see two different shapes of the SAME fraction!
    sides.left.cutIndex = 0;
    sides.right.cutIndex = cuts.length >= 3 ? 2 : 1;
    sides.left.pieceIndex = cuts[sides.left.cutIndex].defaultIdx;
    sides.right.pieceIndex = cuts[sides.right.cutIndex].defaultIdx;

    sides.left.selectEl.value = String(n);
    sides.right.selectEl.value = String(n);

    soundFX.playSlice();
    resetWaterVisuals(false);
    renderCutPills('left');
    renderCutPills('right');
    renderSideSVG('left');
    renderSideSVG('right');

    const cA = cuts[sides.left.cutIndex].name;
    const cB = cuts[sides.right.cutIndex].name;
    setStory(
      `同一個長方形切 1/${n}`,
      `左邊用「${cA}」、右邊用「${cB}」，兩塊 1/${n} 長得完全不一樣！按「🫗 裝水倒進量杯！」看誰比較大！`
    );
  }

  // --- Mode Switcher ('same' vs 'diff') ---
  function setAppMode(mode) {
    clearAnimTimers();
    appMode = mode;
    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });

    if (mode === 'same') {
      sharedFracBar.classList.remove('hidden');
      sides.left.selectEl.classList.add('hidden');
      sides.right.selectEl.classList.add('hidden');
      selectSharedFraction(sharedN);
    } else {
      sharedFracBar.classList.add('hidden');
      sides.left.selectEl.classList.remove('hidden');
      sides.right.selectEl.classList.remove('hidden');
      // Default awesome textbook comparison: 1/3 vs 1/6 (or 1/8)!
      sides.left.n = 3;
      sides.left.cutIndex = 0;
      sides.left.pieceIndex = 1;
      sides.right.n = 6;
      sides.right.cutIndex = 2; // 3x2 格子切!
      sides.right.pieceIndex = 4;
      sides.left.selectEl.value = '3';
      sides.right.selectEl.value = '6';
      resetWaterVisuals(false);
      renderCutPills('left');
      renderCutPills('right');
      renderSideSVG('left');
      renderSideSVG('right');
      setStory(
        '不同分數倒水比大小',
        '左邊選 1/3、右邊選 1/6（或換成 1/8、1/10），按「🫗 裝水倒進量杯！」一眼看出切越多份水量越少！'
      );
    }
  }

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setAppMode(btn.dataset.mode));
  });

  btnSound.addEventListener('click', () => {
    const next = !soundFX.enabled;
    soundFX.setEnabled(next);
    btnSound.classList.toggle('active', next);
    btnSound.textContent = next ? '🔊 音效' : '🔇 靜音';
  });

  btnPourMain.addEventListener('click', () => runPourExperiment());

  btnFillOnly.addEventListener('click', () => {
    if (isPouring) return;
    resetWaterVisuals(false);
    isPouring = true;
    btnPourMain.disabled = true;
    animateFillPieces(() => {
      isPouring = false;
      btnPourMain.disabled = false;
      setStory(
        '👀 先觀察裝滿水的形狀！',
        '兩塊都裝滿藍色的水了！問問小朋友：這兩塊形狀不太一樣，倒進量杯裡會一樣高嗎？再按「🫗 裝水倒進量杯！」揭曉！',
        'warn'
      );
    });
  });

  btnResetWater.addEventListener('click', () => resetWaterVisuals(true));

  // Keep cross-beaker equal guide aligned on window resize
  window.addEventListener('resize', () => {
    if (!globalLevelGuide.classList.contains('hidden') && sides.left.n === sides.right.n) {
      positionGlobalEqualLine(beakerHeightPct(sides.left.n));
    }
  });

  // Initialize!
  initFractionControls();
  setAppMode('same');
})(window);
