// Upright 3D Round Bottle Fraction Equal-Parts Teaching App
// Designed for 3rd-grade visual intuition: ZERO percentage clutter — pure water-level contrast!
(function (global) {
  'use strict';

  const THREE = global.THREE;
  const soundFX = new global.SoundFX();

  // --- DOM Elements ---
  const canvasHost = document.getElementById('canvas-container');
  const storyBanner = document.getElementById('story-banner');
  const storyStepPill = document.getElementById('story-step-pill');
  const storyText = document.getElementById('story-text');
  const compareTitles = document.getElementById('compare-titles');
  const gateButtonsEl = document.getElementById('gate-buttons');
  const demoPlayBtn = document.getElementById('btn-demo-play');
  const demoStepBtn = document.getElementById('btn-demo-step');
  const demoProgressBar = document.getElementById('demo-progress-bar');
  const ansFeedback = document.getElementById('answer-feedback');
  const boxLeft = document.getElementById('box-left');
  const boxRight = document.getElementById('box-right');

  // --- Three.js Scene ---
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
  controls.maxDistance = 24;
  controls.enablePan = false;
  controls.target.set(0, 0, 0);

  // Clean bright studio lighting so glass & blue water pop clearly
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0);
  hemi.position.set(0, 14, 0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfffbeb, 0.9);
  keyLight.position.set(5, 9, 10);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.5);
  rimLight.position.set(-7, 4, -6);
  scene.add(rimLight);

  // Subtle classroom table surface line below the standing bottles
  const tableGrid = new THREE.GridHelper(32, 32, 0xcbd5e1, 0xe2e8f0);
  tableGrid.position.y = -3.54;
  tableGrid.material.transparent = true;
  tableGrid.material.opacity = 0.4;
  scene.add(tableGrid);

  // --- Build Both Upright 3D Transparent Round Bottles ---
  const leftBottle = new global.UprightFractionBottle('vertical', soundFX);
  const rightBottle = new global.UprightFractionBottle('cross', soundFX);
  scene.add(leftBottle.root);
  scene.add(rightBottle.root);

  leftBottle.onStateChange = () => syncGateButtonsUI();
  rightBottle.onStateChange = () => syncGateButtonsUI();

  // --- App State ---
  let currentMode = 'compare'; // 'left' | 'right' | 'compare'
  let focusedSide = 'left'; // in 'compare' mode, which single bottle the child is currently operating
  let camAnim = null;

  const selectLeftBtn = document.getElementById('select-left-bottle');
  const selectRightBtn = document.getElementById('select-right-bottle');
  const gatePanelLabel = document.getElementById('gate-panel-label');

  const demoState = {
    playing: false,
    stepIndex: -1,
    stepTimer: 0,
  };

  // All visible bottles (used for reset / mode setup)
  function getVisibleBottles() {
    if (currentMode === 'left') return [leftBottle];
    if (currentMode === 'right') return [rightBottle];
    return [leftBottle, rightBottle];
  }

  // The ONE single bottle currently controlled by the bottom dock buttons!
  function getFocusedBottle() {
    if (currentMode === 'left') return leftBottle;
    if (currentMode === 'right') return rightBottle;
    return focusedSide === 'left' ? leftBottle : rightBottle;
  }

  function setFocusedSide(side, silent = false) {
    focusedSide = side === 'right' ? 'right' : 'left';
    const isLeft = focusedSide === 'left';
    selectLeftBtn.classList.toggle('active', isLeft);
    selectRightBtn.classList.toggle('active', !isLeft);
    selectLeftBtn.textContent = isLeft ? '👉 左邊的圓（操作中）' : '左邊的圓（點我切換）';
    selectRightBtn.textContent = !isLeft ? '👉 右邊的圓（操作中）' : '右邊的圓（點我切換）';
    rebuildGateButtons();
    if (!silent && currentMode === 'compare') {
      setStory(
        isLeft ? '操作左邊的圓' : '操作右邊的圓',
        isLeft
          ? '現在控制「左邊的圓」！一次只能開 1 個虛線閘門，試著裝水、開門、轉動看看！'
          : '現在控制「右邊的圓」！一次只能開 1 個虛線閘門，試著裝水、開門、轉動看看！'
      );
    }
  }

  selectLeftBtn.addEventListener('click', () => {
    stopDemo();
    setFocusedSide('left');
  });

  selectRightBtn.addEventListener('click', () => {
    stopDemo();
    setFocusedSide('right');
  });

  // --- Camera Framing (Straight-On Upright View with Slight 3D Depth!) ---
  function resetCameraView(immediate = false) {
    const isCompare = currentMode === 'compare';
    // Slight subtle angle (y = 0.65, x = 0.5) so you immediately feel the 3D glass thickness
    // while seeing the exact upright front silhouette and true water level height!
    const pos = isCompare
      ? new THREE.Vector3(0, 0.45, 13.8)
      : new THREE.Vector3(0.45, 0.45, 10.4);
    const target = new THREE.Vector3(0, -0.18, 0);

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
        duration: 0.55,
      };
    }
  }

  function setStory(pill, text, tone = 'info') {
    storyStepPill.textContent = pill;
    storyText.textContent = text;
    storyBanner.classList.remove('tone-success', 'tone-warn');
    if (tone === 'success') storyBanner.classList.add('tone-success');
    if (tone === 'warn') storyBanner.classList.add('tone-warn');
  }

  function resetActiveBottles(silent = false) {
    getVisibleBottles().forEach((b) => {
      b.emptyAll();
      b.closeAllGates(silent);
      b.setTargetRotation(0);
    });
    syncGateButtonsUI();
    demoProgressBar.style.width = '0%';
  }

  function setMode(mode) {
    stopDemo();
    demoState.stepIndex = -1;
    demoState.stepTimer = 0;
    currentMode = mode;

    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });

    if (mode === 'left') {
      leftBottle.root.visible = true;
      leftBottle.root.position.set(0, -0.18, 0);
      rightBottle.root.visible = false;
      compareTitles.classList.add('hidden');
      setStory(
        '左圓：直條切',
        '把左邊的圓立起來當水瓶！按「▶ 自動示範」，看看第 1 格滿滿的水倒進第 2、3 格會變怎樣！'
      );
    } else if (mode === 'right') {
      leftBottle.root.visible = false;
      rightBottle.root.visible = true;
      rightBottle.root.position.set(0, -0.18, 0);
      compareTitles.classList.add('hidden');
      setStory(
        '右圓：十字切',
        '把右邊的圓立起來當水瓶！按「▶ 自動示範」，看看第 1 格滿滿的水倒進每一格是不是都剛好裝滿！'
      );
    } else {
      leftBottle.root.visible = true;
      rightBottle.root.visible = true;
      leftBottle.root.position.set(-3.55, -0.32, 0);
      rightBottle.root.position.set(3.55, -0.32, 0);
      compareTitles.classList.remove('hidden');
      setFocusedSide(focusedSide, true);
      setStory(
        '左右一起比較',
        '點瓶子或上方標籤即可單獨操作左圓或右圓（一次只開 1 個水閘門），也可以按「▶ 自動示範」！'
      );
    }

    resetActiveBottles(true);
    rebuildGateButtons();
    resetCameraView();
  }

  // --- Gate Buttons Dock (Always controls ONE single bottle, strictly 1 gate open at a time!) ---
  function rebuildGateButtons() {
    gateButtonsEl.innerHTML = '';
    const bottle = getFocusedBottle();
    const prefix =
      currentMode === 'compare'
        ? focusedSide === 'left'
          ? '左圓 '
          : '右圓 '
        : '';

    gatePanelLabel.textContent = `🚪 ${prefix}虛線水閘門（一次只開 1 個）`;

    bottle.gates.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.className = 'gate-btn';
      btn.dataset.gateIdx = String(idx);
      btn.innerHTML = `<span class="gate-dot"></span><span>${g.label}</span>`;
      btn.addEventListener('click', () => {
        stopDemo();
        const wasOpen = g.isOpen;
        bottle.toggleGate(idx);
        syncGateButtonsUI();
        setStory(
          wasOpen ? '關上水閘門' : `打開 ${g.label}`,
          wasOpen
            ? `🔒 已把「${g.label}」關上密合！`
            : `🔓 已打開「${g.label}」（其他閘門會自動保持關閉，一次只開 1 個！）`
        );
      });
      gateButtonsEl.appendChild(btn);
    });
    syncGateButtonsUI();
  }

  function syncGateButtonsUI() {
    const btns = gateButtonsEl.querySelectorAll('.gate-btn');
    const bottle = getFocusedBottle();
    btns.forEach((btn) => {
      const idx = Number(btn.dataset.gateIdx);
      const g = bottle.gates[idx];
      if (g) btn.classList.toggle('is-open', g.isOpen);
    });
  }

  // --- Guided Intuitive Teaching Story Scripts (NO percentages — pure visual intuition!) ---
  function getDemoStepsForMode(mode) {
    if (mode === 'left') {
      return [
        {
          pill: '第 1 步',
          text: '💧 先把最左邊的第 1 格裝滿水！你看，整個第 1 格裝得滿滿的，一點空隙都沒有！',
          duration: 2.8,
          tone: 'success',
          action: () => {
            leftBottle.emptyAll();
            leftBottle.closeAllGates(true);
            leftBottle.setTargetRotation(0);
            leftBottle.fillChamber(0, 1.0);
          },
        },
        {
          pill: '第 2 步',
          text: '🍾 把圓形水瓶向右轉橫，讓滿滿的第 1 格轉到最上面，再打開 1↔2 號虛線水閘門！',
          duration: 3.1,
          action: () => {
            leftBottle.setTargetRotation(-Math.PI / 2);
            setTimeout(() => {
              if (currentMode === 'left') {
                leftBottle.setGateOpen(0, true);
                leftBottle.triggerShake(0.7, 0.7);
              }
            }, 650);
          },
        },
        {
          pill: '第 3 步 • 你看到了嗎？',
          text: '😮 關上水閘門、把水瓶擺正搖一搖：哇！水位掉了一大截！第 2 格上面空一大塊，根本裝不滿！',
          duration: 4.0,
          tone: 'warn',
          action: () => {
            leftBottle.finishTransfer(0, 1);
            leftBottle.setGateOpen(0, false);
            leftBottle.setTargetRotation(0);
            setTimeout(() => {
              if (currentMode === 'left') {
                leftBottle.triggerShake(0.85, 0.75);
                soundFX.playNotFullCue();
              }
            }, 500);
          },
        },
        {
          pill: '第 4 步',
          text: '🍾 再把水瓶轉橫、打開 2↔3 號虛線水閘門，讓水流進第 3 格試試看！',
          duration: 3.1,
          action: () => {
            leftBottle.setTargetRotation(-Math.PI / 2);
            setTimeout(() => {
              if (currentMode === 'left') {
                leftBottle.setGateOpen(1, true);
                leftBottle.triggerShake(0.7, 0.7);
              }
            }, 450);
          },
        },
        {
          pill: '第 5 步 • 還是裝不滿！',
          text: '😮 關門擺正搖一搖：第 3 格上面一樣空一大塊，還是裝不滿！',
          duration: 3.5,
          tone: 'warn',
          action: () => {
            leftBottle.finishTransfer(1, 2);
            leftBottle.setGateOpen(1, false);
            leftBottle.setTargetRotation(0);
            setTimeout(() => {
              if (currentMode === 'left') {
                leftBottle.triggerShake(0.8, 0.7);
                soundFX.playNotFullCue();
              }
            }, 500);
          },
        },
        {
          pill: '結論',
          text: '❌ 第 1 格裝得滿，倒進第 2、3 格卻裝不滿 → 這 4 塊面積不一樣大，所以「沒有平分」！',
          duration: 4.5,
          tone: 'warn',
          action: () => {
            leftBottle.triggerShake(0.5, 0.55);
          },
        },
      ];
    }

    if (mode === 'right') {
      return [
        {
          pill: '第 1 步',
          text: '💧 先把左上的第 1 格裝滿水！整個第 1 格滿滿的都是水！',
          duration: 2.8,
          tone: 'success',
          action: () => {
            rightBottle.emptyAll();
            rightBottle.closeAllGates(true);
            rightBottle.setTargetRotation(0);
            rightBottle.fillChamber(0, 1.0);
          },
        },
        {
          pill: '第 2 步',
          text: '🚪 打開第 1 格下面的 1↔2 號虛線門，水直接往下掉進第 2 格！',
          duration: 3.0,
          action: () => {
            rightBottle.setGateOpen(0, true);
            setTimeout(() => {
              if (currentMode === 'right') rightBottle.triggerShake(0.7, 0.7);
            }, 700);
          },
        },
        {
          pill: '第 3 步 • 剛剛好裝滿！',
          text: '✨ 關上水門搖一搖：哇！第 2 格也裝得滿滿的，一點空位都沒有！',
          duration: 3.1,
          tone: 'success',
          action: () => {
            rightBottle.finishTransfer(0, 1);
            rightBottle.setGateOpen(0, false);
            rightBottle.triggerShake(0.75, 0.65);
            soundFX.playFullChime();
          },
        },
        {
          pill: '第 4 步',
          text: '🍾 把水瓶向右轉一格，打開 2↔3 號虛線門，讓水流進第 3 格！',
          duration: 3.2,
          action: () => {
            rightBottle.setTargetRotation(-Math.PI / 2);
            setTimeout(() => {
              if (currentMode === 'right') {
                rightBottle.setGateOpen(1, true);
                rightBottle.triggerShake(0.7, 0.7);
              }
            }, 450);
          },
        },
        {
          pill: '第 5 步 • 又裝得滿滿的！',
          text: '✨ 關門看第 3 格：又是剛剛好滿到頂！再轉一格試試看第 4 格！',
          duration: 2.9,
          tone: 'success',
          action: () => {
            rightBottle.finishTransfer(1, 2);
            rightBottle.setGateOpen(1, false);
            rightBottle.triggerShake(0.65, 0.6);
            soundFX.playFullChime();
          },
        },
        {
          pill: '第 6 步',
          text: '🍾 再向右轉一格，打開 3↔4 號虛線門，讓水流進最後的第 4 格！',
          duration: 3.2,
          action: () => {
            rightBottle.setTargetRotation(-Math.PI);
            setTimeout(() => {
              if (currentMode === 'right') {
                rightBottle.setGateOpen(2, true);
                rightBottle.triggerShake(0.7, 0.7);
              }
            }, 450);
          },
        },
        {
          pill: '結論 • 這就是平分！',
          text: '✅ 擺正看清楚：同一份水放進每一格都「剛剛好裝滿」→ 4 塊面積一樣大 → 有平分成 4 份！',
          duration: 4.5,
          tone: 'success',
          action: () => {
            rightBottle.finishTransfer(2, 3);
            rightBottle.setGateOpen(2, false);
            rightBottle.setTargetRotation(0);
            setTimeout(() => {
              if (currentMode === 'right') {
                rightBottle.triggerShake(0.6, 0.6);
                soundFX.playFullChime();
              }
            }, 500);
          },
        },
      ];
    }

    // Compare mode: Simultaneous upright bottle showdown!
    return [
      {
        pill: '對比 1 / 5',
        text: '💧 兩邊水瓶「同時」把第 1 格裝得滿滿的！',
        duration: 2.8,
        action: () => {
          [leftBottle, rightBottle].forEach((b) => {
            b.emptyAll();
            b.closeAllGates(true);
            b.setTargetRotation(0);
            b.fillChamber(0, 1.0);
          });
        },
      },
      {
        pill: '對比 2 / 5',
        text: '🚪 打開兩邊的 1↔2 號虛線門，讓第 1 格的水往下掉進第 2 格！',
        duration: 3.2,
        action: () => {
          // Turn left bottle horizontal so chamber 1 is straight above chamber 2; right bottle's #1 is already above #2!
          leftBottle.setTargetRotation(-Math.PI / 2);
          setTimeout(() => {
            if (currentMode === 'compare') {
              leftBottle.setGateOpen(0, true);
              rightBottle.setGateOpen(0, true);
              leftBottle.triggerShake(0.65, 0.65);
              rightBottle.triggerShake(0.65, 0.65);
            }
          }, 420);
        },
      },
      {
        pill: '對比 3 / 5 • 一眼就看出來！',
        text: '👀 關上門擺正看水位：左圓第 2 格上面空一大塊（裝不滿！），右圓第 2 格卻「滿滿的裝到頂」！',
        duration: 4.5,
        tone: 'warn',
        action: () => {
          leftBottle.finishTransfer(0, 1);
          rightBottle.finishTransfer(0, 1);
          leftBottle.setGateOpen(0, false);
          rightBottle.setGateOpen(0, false);
          leftBottle.setTargetRotation(0);
          setTimeout(() => {
            if (currentMode === 'compare') {
              leftBottle.triggerShake(0.8, 0.7);
              rightBottle.triggerShake(0.8, 0.7);
              soundFX.playNotFullCue();
            }
          }, 500);
        },
      },
      {
        pill: '對比 4 / 5',
        text: '🍾 再把兩邊的水瓶向右轉一格、打開 2↔3 號門，把水往下倒進第 3 格！',
        duration: 3.3,
        action: () => {
          leftBottle.setTargetRotation(-Math.PI / 2);
          rightBottle.setTargetRotation(-Math.PI / 2);
          setTimeout(() => {
            if (currentMode === 'compare') {
              leftBottle.setGateOpen(1, true);
              rightBottle.setGateOpen(1, true);
              leftBottle.triggerShake(0.7, 0.7);
              rightBottle.triggerShake(0.7, 0.7);
            }
          }, 420);
        },
      },
      {
        pill: '對比 5 / 5 • 答案揭曉！',
        text: '✅ 關門擺正：左圓第 3 格還是裝不滿（沒平分）；右圓每一格都滿滿滿（有平分）！快在右下角 □ 打 ✓！',
        duration: 4.8,
        tone: 'success',
        action: () => {
          leftBottle.finishTransfer(1, 2);
          rightBottle.finishTransfer(1, 2);
          leftBottle.setGateOpen(1, false);
          rightBottle.setGateOpen(1, false);
          leftBottle.setTargetRotation(0);
          rightBottle.setTargetRotation(0);
          setTimeout(() => {
            if (currentMode === 'compare') {
              leftBottle.triggerShake(0.75, 0.65);
              rightBottle.triggerShake(0.75, 0.65);
              soundFX.playFullChime();
            }
          }, 500);
        },
      },
    ];
  }

  function runDemoStep(index) {
    const steps = getDemoStepsForMode(currentMode);
    if (index < 0 || index >= steps.length) {
      stopDemo();
      return;
    }
    demoState.stepIndex = index;
    demoState.stepTimer = 0;
    const step = steps[index];
    setStory(step.pill, step.text, step.tone || 'info');
    step.action();
    syncGateButtonsUI();
    demoProgressBar.style.width = `${Math.round(((index + 1) / steps.length) * 100)}%`;
  }

  function startAutoDemo() {
    const steps = getDemoStepsForMode(currentMode);
    demoState.playing = true;
    demoPlayBtn.textContent = '⏸ 暫停示範';
    demoPlayBtn.classList.add('playing');
    if (demoState.stepIndex < 0 || demoState.stepIndex >= steps.length - 1) {
      runDemoStep(0);
    }
  }

  function stopDemo() {
    demoState.playing = false;
    demoPlayBtn.textContent = '▶ 自動示範';
    demoPlayBtn.classList.remove('playing');
  }

  // --- Button Bindings ---
  demoPlayBtn.addEventListener('click', () => {
    if (demoState.playing) stopDemo();
    else startAutoDemo();
  });

  demoStepBtn.addEventListener('click', () => {
    stopDemo();
    const steps = getDemoStepsForMode(currentMode);
    const nextIdx = demoState.stepIndex + 1 >= steps.length ? 0 : demoState.stepIndex + 1;
    runDemoStep(nextIdx);
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    stopDemo();
    demoState.stepIndex = -1;
    resetActiveBottles(false);
    setStory('重新開始', '水瓶已清空並擺正，可以重新裝水或按「▶ 自動示範」！');
  });

  document.getElementById('btn-fill-1').addEventListener('click', () => {
    stopDemo();
    const b = getFocusedBottle();
    b.fillChamber(0, 1.0);
    setStory('裝滿第 1 格', '💧 正在幫第 1 格裝滿水！裝滿後打開 1 個虛線門，轉動水瓶讓水往下掉看看吧！');
  });

  document.getElementById('btn-empty').addEventListener('click', () => {
    stopDemo();
    getFocusedBottle().emptyAll();
    setStory('已倒空', '這個水瓶的水已經倒空囉！');
  });

  document.getElementById('btn-gates-close').addEventListener('click', () => {
    stopDemo();
    getFocusedBottle().closeAllGates(false);
    syncGateButtonsUI();
  });

  document.getElementById('btn-rot-left').addEventListener('click', () => {
    stopDemo();
    getFocusedBottle().rotateBy(Math.PI / 2);
  });

  document.getElementById('btn-rot-right').addEventListener('click', () => {
    stopDemo();
    getFocusedBottle().rotateBy(-Math.PI / 2);
  });

  document.getElementById('btn-rot-upright').addEventListener('click', () => {
    stopDemo();
    getFocusedBottle().setTargetRotation(0);
  });

  document.getElementById('btn-shake').addEventListener('click', () => {
    getFocusedBottle().triggerShake(1.15, 0.9);
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  document.getElementById('btn-cam-reset').addEventListener('click', () => resetCameraView());

  const btnSound = document.getElementById('btn-sound');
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

  // --- Worksheet Answer Box (□ 打 ✓) ---
  document.getElementById('ans-left').addEventListener('click', () => {
    boxLeft.textContent = '✗';
    boxLeft.className = 'box-square wrong';
    ansFeedback.textContent = '再看看喔！左邊第 1 格的水倒進第 2 格裝不滿，4 塊不一樣大！';
    ansFeedback.className = 'answer-feedback wrong';
    soundFX.playAnswer(false);
  });

  document.getElementById('ans-right').addEventListener('click', () => {
    boxRight.textContent = '✓';
    boxRight.className = 'box-square correct';
    ansFeedback.textContent = '🎉 答對了！右邊每一格都剛好裝得滿滿的，4 塊一樣大，有平分！';
    ansFeedback.className = 'answer-feedback correct';
    soundFX.playAnswer(true);
    setStory(
      '🎉 答對了！',
      '右邊十字切的 4 格裝進同一份水都剛剛好裝滿，每一塊面積完全一樣大，這就是「平分」！',
      'success'
    );
  });

  // --- 3D Raycasting: Tap Directly on Any Dashed Gate Knob ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  function getInteractiveGates() {
    const arr = [];
    if (leftBottle.root.visible) arr.push(...leftBottle.interactiveGateMeshes);
    if (rightBottle.root.visible) arr.push(...rightBottle.interactiveGateMeshes);
    return arr;
  }

  function updatePointer(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(getInteractiveGates(), false);
    leftBottle.setGateHover(-1);
    rightBottle.setGateHover(-1);
    if (hits.length > 0) {
      const meta = hits[0].object.userData;
      meta.container.setGateHover(meta.gateIndex);
      canvasHost.classList.add('pointer-hover');
    } else {
      canvasHost.classList.remove('pointer-hover');
    }
  });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 7) return;
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    // 1. Check direct gate click first
    const gateHits = raycaster.intersectObjects(getInteractiveGates(), false);
    if (gateHits.length > 0) {
      stopDemo();
      const meta = gateHits[0].object.userData;
      if (currentMode === 'compare') {
        const clickedSide = meta.container === leftBottle ? 'left' : 'right';
        if (focusedSide !== clickedSide) setFocusedSide(clickedSide, true);
      }
      const g = meta.container.gates[meta.gateIndex];
      const wasOpen = g.isOpen;
      meta.container.toggleGate(meta.gateIndex);
      syncGateButtonsUI();
      setStory(
        wasOpen ? '關上水閘門' : `打開 ${g.label}`,
        wasOpen
          ? `🔒 已把「${g.label}」關上密合！`
          : `🔓 已打開「${g.label}」（其他閘門自動關閉，一次只開 1 個！）`
      );
      return;
    }

    // 2. In compare mode, clicking anywhere on a bottle selects it cleanly!
    if (currentMode === 'compare') {
      const bottleHits = raycaster.intersectObjects(
        [leftBottle.bottleHitMesh, rightBottle.bottleHitMesh],
        false
      );
      if (bottleHits.length > 0) {
        stopDemo();
        const clickedSide = bottleHits[0].object.userData.container === leftBottle ? 'left' : 'right';
        if (focusedSide !== clickedSide) {
          setFocusedSide(clickedSide);
        }
      }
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

  // --- Main Render Loop ---
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.08, clock.getDelta());
    const elapsed = clock.elapsedTime;

    if (camAnim) {
      camAnim.t += dt / camAnim.duration;
      const p = Math.min(1, camAnim.t);
      const ease = 1 - Math.pow(1 - p, 3);
      camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
      if (p >= 1) camAnim = null;
    }
    controls.update();

    if (demoState.playing) {
      const steps = getDemoStepsForMode(currentMode);
      const cur = steps[demoState.stepIndex];
      if (cur) {
        demoState.stepTimer += dt;
        if (demoState.stepTimer >= cur.duration) {
          if (demoState.stepIndex + 1 < steps.length) {
            runDemoStep(demoState.stepIndex + 1);
          } else {
            stopDemo();
          }
        }
      }
    }

    let maxAudio = 0;
    if (leftBottle.root.visible) maxAudio = Math.max(maxAudio, leftBottle.update(dt, elapsed));
    if (rightBottle.root.visible) maxAudio = Math.max(maxAudio, rightBottle.update(dt, elapsed));
    soundFX.setFlowIntensity(maxAudio);

    renderer.render(scene, camera);
  }

  // Start in Side-by-Side Upright Bottle Mode (matches the textbook picture right away!)
  setMode('compare');
  resetCameraView(true);
  animate();
})(window);
