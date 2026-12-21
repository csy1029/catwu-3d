// ============================================================
// 输入
// ============================================================
function isMoveCode(code) {
  return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
    code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight';
}

function onKeyDown(event) {
  const code = event.code;
  if (game.mode === 'pvp') {
    if (code === 'Space') {
      event.preventDefault();
      if (!event.repeat) pvpTap();
    }
    return;
  }
  if (game.mode === 'duel') {
    if (code === 'Space') {
      event.preventDefault();
      if (!event.repeat) duelTap();
    }
    return;
  }
  if (game.mode === 'encounter') {
    if (code === 'KeyE') {
      event.preventDefault();
      if (!event.repeat) tryPlayDead('cat');
    }
    return;
  }
  if (game.mode !== 'playing') return;
  if (isMoveCode(code)) {
    keysDown.add(code);
    event.preventDefault();
    return;
  }
  if (code === 'KeyQ') {
    event.preventDefault();
    if (!event.repeat) useGum();
  } else if (code === 'KeyH') {
    event.preventDefault();
    if (!event.repeat) tryHiss();
  } else if (code === 'KeyF') {
    event.preventDefault();
    if (!event.repeat) tryEat();
  } else if (code === 'KeyE') {
    event.preventDefault();
    if (!event.repeat) {
      updateInteractionState();
      if (game.location === 'interior' && game.roomInteraction && game.roomInteraction.kind === 'rest') {
        handleRoomAction();
      } else {
        handleInteract();
      }
    }
  }
}

function onKeyUp(event) {
  if (!isMoveCode(event.code)) return;
  keysDown.delete(event.code);
  if (game.mode === 'playing') event.preventDefault();
}

function onVisibilityChange() {
  if (document.hidden) clearInputState();
  lastTime = nowMs();
}

function bindButtonAction(button, action) {
  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    action();
  });
  button.addEventListener('click', (event) => {
    if (event.detail === 0) action();
  });
}

function bindChoiceButton(button, choice) {
  bindButtonAction(button, () => chooseAction(choice));
}

function bindJoystick() {
  const base = els.joystick;
  const knob = els.joystickKnob;
  const maxTravel = () => Math.min(base.clientWidth || 122, base.clientHeight || 122) * 0.26;
  const updateFromPointer = (event) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const len = Math.sqrt(dx * dx + dy * dy);
    const maxR = maxTravel();
    if (len > maxR && len > 0) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    joystick.x = clamp(dx / maxR, -1, 1);
    joystick.z = clamp(-dy / maxR, -1, 1);
    knob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
  };
  base.addEventListener('pointerdown', (event) => {
    if (game.mode !== 'playing') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (joystick.active) return;
    event.preventDefault();
    joystick.active = true;
    joystick.pointerId = event.pointerId;
    try { base.setPointerCapture(event.pointerId); } catch (error) { /* 忽略 */ }
    updateFromPointer(event);
  });
  base.addEventListener('pointermove', (event) => {
    if (!joystick.active || event.pointerId !== joystick.pointerId) return;
    event.preventDefault();
    updateFromPointer(event);
  });
  const release = (event) => {
    if (!joystick.active) return;
    if (event && event.pointerId !== undefined && event.pointerId !== joystick.pointerId) return;
    joystick.active = false;
    joystick.pointerId = null;
    joystick.x = 0;
    joystick.z = 0;
    knob.style.transform = 'translate(0px, 0px)';
  };
  base.addEventListener('pointerup', release);
  base.addEventListener('pointercancel', release);
  base.addEventListener('lostpointercapture', release);
  base.addEventListener('contextmenu', (event) => event.preventDefault());
}

function cameraCanRotate() {
  return game.mode === 'playing' && game.location === 'street' && !!game.player;
}

function bindCameraOrbit() {
  const canvas = els.canvas;
  const pointerDistance = () => {
    const list = Array.from(cameraOrbitInput.pointers.values());
    if (list.length < 2) return 0;
    return Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (!cameraCanRotate()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    cameraOrbitInput.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (cameraOrbitInput.pointers.size === 1) {
      cameraOrbitInput.dragPointerId = event.pointerId;
    } else if (cameraOrbitInput.pointers.size === 2) {
      cameraOrbitInput.pinchDistance = pointerDistance();
    }
    try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* 忽略 */ }
  });
  window.addEventListener('pointermove', (event) => {
    if (!cameraOrbitInput.pointers.has(event.pointerId)) return;
    if (!cameraCanRotate()) {
      resetCameraOrbitPointers();
      return;
    }
    const previous = cameraOrbitInput.pointers.get(event.pointerId);
    cameraOrbitInput.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (cameraOrbitInput.pointers.size === 1) {
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      game.camera.yaw = (Number(game.camera.yaw) || 0) - dx * CONFIG.cameraYawSpeed;
      game.camera.pitch = clamp(
        (Number(game.camera.pitch) || CONFIG.cameraPitchDefault) + dy * CONFIG.cameraPitchSpeed,
        CONFIG.cameraPitchMin,
        CONFIG.cameraPitchMax
      );
    } else if (cameraOrbitInput.pointers.size === 2) {
      const currentDistance = pointerDistance();
      if (cameraOrbitInput.pinchDistance > 0 && currentDistance > 0) {
        game.camera.distance = clamp(
          (Number(game.camera.distance) || getDefaultCameraDistance()) *
            (cameraOrbitInput.pinchDistance / currentDistance),
          CONFIG.cameraDistanceMin,
          CONFIG.cameraDistanceMax
        );
      }
      cameraOrbitInput.pinchDistance = currentDistance;
    }
    event.preventDefault();
  }, { passive: false });
  const release = (event) => {
    if (!cameraOrbitInput.pointers.has(event.pointerId)) return;
    cameraOrbitInput.pointers.delete(event.pointerId);
    try { canvas.releasePointerCapture(event.pointerId); } catch (error) { /* 忽略 */ }
    const remaining = Array.from(cameraOrbitInput.pointers.keys());
    cameraOrbitInput.dragPointerId = remaining.length ? remaining[0] : null;
    cameraOrbitInput.pinchDistance = remaining.length === 2 ? pointerDistance() : 0;
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    if (!cameraCanRotate()) return;
    event.preventDefault();
    game.camera.distance = clamp(
      (Number(game.camera.distance) || getDefaultCameraDistance()) +
        Math.sign(event.deltaY) * CONFIG.cameraZoomWheelStep,
      CONFIG.cameraDistanceMin,
      CONFIG.cameraDistanceMax
    );
  }, { passive: false });
}

function bindEvents() {
  els.btnStart.addEventListener('click', startGame);
  els.btnRestart.addEventListener('click', startGame);
  if (els.btnMultiplayer) els.btnMultiplayer.addEventListener('click', networkOpenScreen);
  if (els.btnMultiBack) els.btnMultiBack.addEventListener('click', networkCloseScreen);
  if (els.btnCreateRoom) els.btnCreateRoom.addEventListener('click', networkCreateRoom);
  if (els.btnJoinRoom) els.btnJoinRoom.addEventListener('click', networkJoinRoom);
  if (els.btnCopyRoom) els.btnCopyRoom.addEventListener('click', networkCopyRoomCode);
  if (els.btnCopyEndpoint) els.btnCopyEndpoint.addEventListener('click', networkCopyEndpoint);
  if (els.btnLeaveRoom) els.btnLeaveRoom.addEventListener('click', () => networkLeaveRoom(true));
  if (els.multiplayerRoom) els.multiplayerRoom.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') networkJoinRoom();
  });
  els.btnGum.addEventListener('click', useGum);
  els.btnHiss.addEventListener('click', tryHiss);
  els.btnEat.addEventListener('click', tryEat);
  els.btnRoomAction.addEventListener('click', handleRoomAction);
  els.btnInteract.addEventListener('click', handleInteract);
  bindChoiceButton(els.btnAttack, 'attack');
  bindChoiceButton(els.btnBlock, 'block');
  bindButtonAction(els.btnEscape, escapeEncounter);
  if (els.btnPlayDead) els.btnPlayDead.addEventListener('click', () => tryPlayDead('cat'));
  els.btnMash.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    duelTap();
  });
  if (els.btnPvpYes) els.btnPvpYes.addEventListener('click', pvpOfferYes);
  if (els.btnPvpNo) els.btnPvpNo.addEventListener('click', pvpOfferNo);
  if (els.btnPvpAccept) els.btnPvpAccept.addEventListener('click', pvpAcceptInvite);
  if (els.btnPvpReject) els.btnPvpReject.addEventListener('click', pvpRejectInvite);
  if (els.btnPvpCancel) els.btnPvpCancel.addEventListener('click', pvpCancelInvite);
  if (els.btnPvpMash) els.btnPvpMash.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    pvpTap();
  });
  els.skillCards.addEventListener('click', (event) => {
    const button = event.target && event.target.closest ? event.target.closest('.skill-card') : null;
    if (!button) return;
    chooseSkill(button.getAttribute('data-skill-id'));
  });
  bindJoystick();
  bindCameraOrbit();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearInputState);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => onResize());
    observer.observe(els.shell);
  }
  els.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

function showFatalError(error) {
  const message = '3D 画面初始化失败：' + (error && error.message ? error.message : 'WebGL 不可用') +
    '\n请使用支持 WebGL 的现代浏览器（Edge / Chrome / Safari / Firefox），确认已开启硬件加速，然后刷新页面。';
  if (els.fatalError) {
    els.fatalError.textContent = message;
    els.fatalError.hidden = false;
  }
  console.warn('[老吴] ' + message);
}
