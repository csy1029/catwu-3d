// ============================================================
// 镜头、动画与主循环
// ============================================================
let lastTime = 0;

function computeCameraPose() {
  const width = Math.max(1, window.innerWidth || 1);
  const height = Math.max(1, window.innerHeight || 1);
  const portrait = width / height < 0.82;
  const player = game.player;
  if (game.location === 'interior') {
    const back = portrait ? 8.4 : 6.2;
    const camHeight = portrait ? 7.4 : 5.2;
    const sideOffset = portrait ? -0.25 : -0.65;
    cameraDesired.set(player.x + sideOffset, camHeight, player.z - back);
    cameraLookTarget.set(player.x, 0.9, player.z + 1.5);
    return;
  }
  const orbit = game.camera || { yaw: 0, pitch: CONFIG.cameraPitchDefault, distance: portrait ? CONFIG.cameraDistancePortrait : CONFIG.cameraDistanceDesktop };
  const yaw = Number(orbit.yaw) || 0;
  const pitch = clamp(
    Number(orbit.pitch) || CONFIG.cameraPitchDefault,
    CONFIG.cameraPitchMin,
    CONFIG.cameraPitchMax
  );
  const distance = clamp(
    Number(orbit.distance) || (portrait ? CONFIG.cameraDistancePortrait : CONFIG.cameraDistanceDesktop),
    CONFIG.cameraDistanceMin,
    CONFIG.cameraDistanceMax
  );
  const targetHeight = Number(CONFIG.cameraTargetHeight) || 1.2;
  const elevation = Number(player.elevation) || 0;
  const horizontal = Math.cos(pitch) * distance;
  const vertical = Math.sin(pitch) * distance;
  cameraDesired.set(
    player.x - Math.sin(yaw) * horizontal,
    targetHeight + vertical + elevation,
    player.z - Math.cos(yaw) * horizontal
  );
  cameraLookTarget.set(player.x, targetHeight + elevation, player.z);
  const back = portrait ? 11.6 : 9.2;
  const camHeight = portrait ? 7.6 : 5.9;
  if (game.mode === 'trucked' && game.trucked) {
    cameraDesired.set(player.x * 0.95, camHeight * 0.82, player.z - back * 0.72);
    cameraLookTarget.set(player.x, 0.55, player.z + 1.2);
  } else if (game.mode === 'counterTruck' && game.counterTruck) {
    cameraDesired.set(player.x * 0.94, camHeight * 0.94, player.z - back * 0.8);
    cameraLookTarget.set(player.x, 1.5, player.z + 1.0);
  } else if (game.mode === 'duel' || game.mode === 'pvp') {
    cameraDesired.set(player.x * 0.96, camHeight * 0.88, player.z - back * 0.78);
    cameraLookTarget.set(player.x, 1.15, player.z + 1.4);
  }
  const margin = Math.max(0.1, Number(CONFIG.cameraCollisionMargin) || 0.35);
  cameraDesired.z = clamp(cameraDesired.z, BOUNDS.minZ + margin, BOUNDS.maxZ - margin);
  const bounds = getPlayerStreetBoundsAt(cameraDesired.z);
  cameraDesired.x = clamp(cameraDesired.x, bounds.minX + margin, bounds.maxX - margin);
  cameraDesired.y = Math.max(Number(CONFIG.cameraMinHeight) || 1.1, cameraDesired.y);
}

function resetCameraImmediate() {
  if (!camera || !cameraDesired || !game.player) return;
  computeCameraPose();
  camera.position.copy(cameraDesired);
  cameraLookCurrent.copy(cameraLookTarget);
  camera.lookAt(cameraLookCurrent);
}

function updateCamera(dt) {
  if (!camera || !game.player) return;
  computeCameraPose();
  if (dt <= 0) {
    camera.position.copy(cameraDesired);
    cameraLookCurrent.copy(cameraLookTarget);
  } else {
    const k = 1 - Math.exp(-CONFIG.cameraFollow * dt);
    const kLook = 1 - Math.exp(-CONFIG.cameraFollow * 1.35 * dt);
    camera.position.lerp(cameraDesired, k);
    cameraLookCurrent.lerp(cameraLookTarget, kLook);
  }
  camera.lookAt(cameraLookCurrent);
  const shake = game.mode === 'trucked' && game.trucked
    ? game.trucked.shake
    : (game.mode === 'counterTruck' && game.counterTruck ? game.counterTruck.shake : 0);
  if (shake > 0) {
    camera.position.x += Math.sin(game.clock * 73) * 0.05 * shake;
    camera.position.y += Math.cos(game.clock * 61) * 0.04 * shake;
    camera.lookAt(cameraLookCurrent);
  }
}

function updateEffects(dt) {
  for (let i = game.effects.length - 1; i >= 0; i--) {
    const effect = game.effects[i];
    effect.age += dt;
    const t = clamp(effect.age / effect.duration, 0, 1);
    if (t >= 1) {
      if (effect.mesh.parent) effect.mesh.parent.remove(effect.mesh);
      if (effect.mesh.geometry) effect.mesh.geometry.dispose();
      if (effect.mesh.material) effect.mesh.material.dispose();
      game.effects.splice(i, 1);
      continue;
    }
    if (effect.kind === 'ring') {
      const s = 1 + easeOutCubic(t) * 3.2;
      effect.mesh.scale.set(s, s, s);
      effect.mesh.material.opacity = (1 - t) * 0.78;
    }
  }
}

function updateFloaters(dt) {
  for (let i = game.floaters.length - 1; i >= 0; i--) {
    const floater = game.floaters[i];
    floater.age += dt;
    const t = clamp(floater.age / floater.duration, 0, 1);
    if (t >= 1) {
      disposeNameSprite(floater.sprite);
      game.floaters.splice(i, 1);
      continue;
    }
    floater.sprite.position.y = floater.startY + easeOutCubic(t) * floater.rise;
    floater.sprite.material.opacity = 1 - Math.pow(t, 2);
  }
}

function updateVisuals(dt) {
  const player = game.player;
  if (!player) return;
  const clock = game.clock;
  const speedK = 1 - Math.exp(-13 * dt);
  player.yaw = angleLerp(player.yaw, player.targetYaw, speedK);
  const playerHitOffset = getHitVisualOffset(player);
  const playerGrappleOffset = getGrappleOffset(player);
  player.root.position.set(player.x + playerHitOffset.x + playerGrappleOffset.x, (Number(player.elevation) || 0) + (player.jumpY || 0), player.z + playerHitOffset.z + playerGrappleOffset.z);
  player.root.rotation.y = player.yaw;
  player.root.rotation.z = playerHitOffset.rot + playerGrappleOffset.rot;

  const base = player.baseScale;
  const flatten = clamp(player.flatten, 0, 1);
  const bounce = (game.mode === 'playing' && player.moving)
    ? Math.abs(Math.sin(player.walkPhase)) * 0.055 * Math.min(1, player.moveAmount)
    : Math.sin(clock * 2.2) * 0.015;
  const swing = (game.mode === 'playing' && player.moving)
    ? Math.sin(player.walkPhase) * 0.62 * Math.min(1, player.moveAmount)
    : 0;
  const flattenScaleX = 1 + 0.16 * flatten;
  const flattenScaleY = 1 - 0.88 * flatten;
  player.rig.scale.set(base * flattenScaleX, base * flattenScaleY, base * flattenScaleX);
  player.rig.position.y = bounce * (1 - flatten);
  const legSigns = [1, -1, -1, 1];
  for (let i = 0; i < player.legPivots.length; i++) {
    player.legPivots[i].rotation.x = swing * legSigns[i];
  }
  const tailAmp = (game.mode === 'duel' || game.mode === 'pvp') ? 0.6 : 0.28;
  player.tailGroup.rotation.y = Math.sin(clock * (game.mode === 'duel' ? 9 : 2.6) + 0.4) * tailAmp;
  player.head.rotation.x = Math.sin(clock * 1.8) * 0.025 * (1 - flatten);
  const showNameTags = game.mode !== 'encounter' && game.mode !== 'duel' && game.mode !== 'pvp' &&
    game.mode !== 'trucked' && game.mode !== 'counterTruck';
  if (player.nameSprite) player.nameSprite.visible = showNameTags && flatten < 0.15;
  if (player.nameSprite) player.nameSprite.position.y = 2.14 - flatten * 1.3;

  // 其他猫（平滑位置插值 + 速度驱动步态动画）
  const yawK = 1 - Math.exp(-10 * dt);
  const posK = 1 - Math.exp(-16 * dt);
  for (const cat of game.cats) {
    if (cat.state === 'removed') continue;
    if (cat.renderX == null || Math.abs(cat.x - cat.renderX) > 5 || Math.abs(cat.z - cat.renderZ) > 5) {
      cat.renderX = cat.x;
      cat.renderZ = cat.z;
    } else {
      cat.renderX += (cat.x - cat.renderX) * posK;
      cat.renderZ += (cat.z - cat.renderZ) * posK;
    }
    const catHitOffset = getHitVisualOffset(cat);
    const catGrappleOffset = getGrappleOffset(cat);
    cat.root.position.set(
      cat.renderX + catHitOffset.x + catGrappleOffset.x,
      0,
      cat.renderZ + catHitOffset.z + catGrappleOffset.z
    );
    cat.root.rotation.z = catHitOffset.rot + catGrappleOffset.rot;
    if (cat.state === 'idle') {
      const near = dist2D(cat.x, cat.z, player.x, player.z) < 11;
      const wandering = !!(cat.wander && cat.wander.mode === 'move') && !cat.seekingFood;
      if (near && !wandering && !cat.chasingPlayer) {
        const avoiding = game.clock < (cat.encounterReadyAt || 0);
        cat.targetYaw = yawTo(cat.x, cat.z, player.x, player.z) + (avoiding ? Math.PI : 0);
      }
      cat.yaw = angleLerp(cat.yaw, cat.targetYaw, yawK * (cat.chasingPlayer || wandering ? 1.15 : 0.7));
    } else {
      cat.yaw = angleLerp(cat.yaw, cat.targetYaw, yawK * 1.4);
    }
    const catMoving = (cat.state === 'idle' && (cat.chasingPlayer || (cat.wander && cat.wander.mode === 'move') || cat.seekingFood)) ||
      cat.state === 'scared' || cat.state === 'investigate';
    const moveSpeed = Number(cat.moveSpeed) || (cat.chasingPlayer ? 2.3 : (cat.wander && cat.wander.speed) || 1.25);
    const targetBlend = catMoving ? 1 : 0;
    cat.moveBlend = (cat.moveBlend || 0) + (targetBlend - (cat.moveBlend || 0)) * (1 - Math.exp(-12 * dt));
    if (catMoving) {
      cat.walkPhase = (cat.walkPhase || cat.seed || 0) + dt * (3.2 + moveSpeed * 3.4);
    }
    const catSwing = Math.sin(cat.walkPhase || 0) * 0.48 * cat.moveBlend;
    if (cat.legPivots) {
      for (let i = 0; i < cat.legPivots.length; i++) {
        cat.legPivots[i].rotation.x = catSwing * (i === 0 || i === 3 ? 1 : -1);
      }
    }
    cat.root.rotation.y = cat.yaw;
    if (cat.state === 'duel') {
      cat.rig.position.y = Math.abs(Math.sin(clock * 8 + cat.seed)) * 0.045;
    } else if (cat.moveBlend > 0.02) {
      cat.rig.position.y = Math.abs(Math.sin(cat.walkPhase || 0)) * 0.045 * cat.moveBlend;
    } else {
      cat.rig.position.y = Math.sin(clock * 2.1 + cat.seed) * 0.02;
    }
    cat.tailGroup.rotation.y = Math.sin(clock * (cat.state === 'duel' ? 8 : (cat.chasingPlayer ? 5.2 : 2.6)) + cat.seed) * 0.34;
    if (cat.nameSprite) cat.nameSprite.visible = showNameTags;
  }

  // 路人（平滑插值，避免联机/高帧率抖动）
  for (const ped of game.peds) {
    if (ped.renderX == null || Math.abs(ped.x - ped.renderX) > 5 || Math.abs(ped.z - ped.renderZ) > 5) {
      ped.renderX = ped.x;
      ped.renderZ = ped.z;
    } else {
      ped.renderX += (ped.x - ped.renderX) * posK;
      ped.renderZ += (ped.z - ped.renderZ) * posK;
    }
    ped.root.position.set(ped.renderX, 0, ped.renderZ);
    ped.root.rotation.y = ped.yaw;
    const fleeing = ped.state === 'fleeing';
    const photo = ped.state === 'photo';
    const arguing = ped.state === 'arguing';
    const shocked = ped.state === 'shocked';
    const swing = Math.sin(ped.walkPhase) * (fleeing ? 1.05 : 0.55);
    ped.legPivots[0].rotation.x = swing;
    ped.legPivots[1].rotation.x = -swing;
    if (ped.photoPhone) ped.photoPhone.visible = photo;
    if (fleeing) {
      ped.armPivots[0].rotation.x = -2.35 + Math.sin(ped.walkPhase * 2) * 0.18;
      ped.armPivots[1].rotation.x = -2.35 - Math.sin(ped.walkPhase * 2) * 0.18;
    } else if (photo) {
      ped.armPivots[0].rotation.x = -0.35;
      ped.armPivots[1].rotation.x = -1.95;
    } else if (arguing) {
      ped.armPivots[0].rotation.x = -0.75;
      ped.armPivots[1].rotation.x = -0.95 + Math.sin(ped.walkPhase * 2) * 0.25;
    } else if (shocked) {
      ped.armPivots[0].rotation.x = -1.55;
      ped.armPivots[1].rotation.x = -1.55;
    } else {
      ped.armPivots[0].rotation.x = -swing * 0.75;
      ped.armPivots[1].rotation.x = swing * 0.75;
    }
    ped.rig.position.y = Math.abs(Math.sin(ped.walkPhase)) * (fleeing ? 0.08 : 0.035);
  }

  // 大狗（平滑插值）
  for (const dog of game.dogs) {
    if (dog.renderX == null || Math.abs(dog.x - dog.renderX) > 5 || Math.abs(dog.z - dog.renderZ) > 5) {
      dog.renderX = dog.x;
      dog.renderZ = dog.z;
    } else {
      dog.renderX += (dog.x - dog.renderX) * posK;
      dog.renderZ += (dog.z - dog.renderZ) * posK;
    }
    dog.root.position.set(dog.renderX, 0, dog.renderZ);
    dog.root.rotation.y = dog.yaw;
    const swinging = dog.state === 'chase' ? 1.0
      : (dog.state === 'retreat' || dog.state === 'lured' ? 0.8
        : (dog.state === 'alert' || dog.state === 'distracted' ? 0.12 : 0.42));
    const swing = Math.sin(dog.walkPhase) * swinging;
    for (let i = 0; i < dog.legPivots.length; i++) {
      dog.legPivots[i].rotation.x = (i === 0 || i === 3 ? 1 : -1) * swing;
    }
    dog.rig.position.y = Math.abs(Math.sin(dog.walkPhase)) * (dog.state === 'chase' ? 0.075 : 0.035);
    if (dog.tailGroup) {
      dog.tailGroup.rotation.y = Math.sin(clock * (dog.state === 'chase' ? 8 : 2.6) + dog.seed) * (dog.state === 'alert' ? 0.1 : 0.3);
    }
    if (dog.nameSprite) {
      dog.nameSprite.visible = showNameTags;
      dog.nameSprite.material.color.setHex(
        dog.state === 'chase' ? 0xff9d8f
          : (dog.state === 'alert' ? 0xffd08a
            : (dog.state === 'investigate' ? 0xd9e6a8
              : (dog.state === 'lured' ? 0xffe38a
                : (dog.state === 'distracted' ? 0xa8e6a3 : 0xffffff))))
      );
    }
  }

  // 卡车
  const counterTruck = game.mode === 'counterTruck' && game.counterTruck ? game.counterTruck.truck : null;
  for (const truck of game.trucks) {
    if (truck === counterTruck) continue;
    truck.root.position.set(truck.x, 0, truck.z);
    truck.root.rotation.set(0, Math.PI, 0);
    truck.rig.position.y = Math.sin(clock * 24 + truck.id) * 0.012;
    truck.rig.scale.set(1, 1, 1);
    if (truck.labelSprite) truck.labelSprite.visible = true;
    const beamsOn = getDayNightPhase() === 'night';
    for (const beam of truck.headlightBeams || []) beam.visible = beamsOn;
  }

  // 食物
  for (const food of game.foods) {
    food.root.position.set(food.x, 0, food.z);
    food.rig.position.y = Math.sin(clock * 2.4 + food.phase) * 0.08;
    food.rig.rotation.y = clock * 1.8 + food.phase;
    const ratio = food.maxLife > 0 ? food.life / food.maxLife : 1;
    const s = ratio < 0.2 ? Math.max(0.4, ratio / 0.2) : 1;
    food.root.scale.setScalar(s);
  }
}

function networkUpdate(dt) {
  if (!network.active) {
    networkUpdateRemotePlayers(dt);
    return;
  }
  network.sendTimer = (network.sendTimer || 0) - dt;
  if (network.sendTimer <= 0) {
    network.sendTimer = Math.max(0.05, (Number(CONFIG.networkStateIntervalMs) || 120) / 1000);
    networkSendState();
  }
  networkUpdateRemotePlayers(dt);
}

const ACTIVE_PLAY_MODES = new Set(['playing', 'encounter', 'duel', 'trucked', 'counterTruck']);
const EXPOSURE_SKIP_MODES = new Set(['menu', 'gameover', 'pvp', 'dogEat']);

function update(dt) {
  if (!threeReady || !game.player) return;
  game.clock += dt;
  game.modeTime += dt;
  if (ACTIVE_PLAY_MODES.has(game.mode)) {
    updateSkillTimers(dt);
    updateTimedBuffs(dt);
    if (game.location === 'street' && !world.shared) {
      updateDayNight(dt);
      updateSeason(dt);
    }
  }
  if (!EXPOSURE_SKIP_MODES.has(game.mode)) {
    updateWinterExposure(dt);
  }
  if (game.mode === 'playing') updatePlaying(dt);
  else if (game.mode === 'encounter') updateEncounter(dt);
  else if (game.mode === 'duel') updateDuel(dt);
  else if (game.mode === 'trucked') updateTrucked(dt);
  else if (game.mode === 'counterTruck') updateCounterTruck(dt);
  else if (game.mode === 'menu') updateMenu(dt);
  else if (game.mode === 'dogEat') updateDogSwallow(dt);
  worldAuthorityUpdate(dt);
  pvpUpdate(dt);
  updateEffects(dt);
  updateHitFeedback(dt);
  updateGrapple(dt);
  updateTempFx(dt);
  updateFloaters(dt);
  updateAchievementPopups();
  updatePrankVisuals();
  updateCamera(dt);
  updateVisuals(dt);
  if (world.shared) worldUpdateSharedVisibility();
  networkUpdate(dt);
  syncUI(false);
}

const perfMonitor = { avgDt: 1 / 60, slowSeconds: 0, downgraded: false };

function adaptRenderQuality(dt) {
  if (perfMonitor.downgraded || !renderer || dt <= 0) return;
  perfMonitor.avgDt = perfMonitor.avgDt * 0.92 + dt * 0.08;
  if (perfMonitor.avgDt > 1 / 28) {
    perfMonitor.slowSeconds += dt;
    if (perfMonitor.slowSeconds >= 2.2) {
      perfMonitor.downgraded = true;
      if (renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(1);
        console.info('[渲染自适应] 检测到持续低帧率，已将像素比降至 1.0 以提升流畅度。');
      }
    }
  } else {
    perfMonitor.slowSeconds = Math.max(0, perfMonitor.slowSeconds - dt * 0.5);
  }
}

function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  update(dt);
  adaptRenderQuality(dt);
  if (threeReady && renderer && scene && camera) renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function onResize() {
  const width = Math.max(1, els.shell.clientWidth || window.innerWidth || 1);
  const height = Math.max(1, els.shell.clientHeight || window.innerHeight || 1);
  const limits = getLimits();
  if (renderer) {
    const dpr = Math.min(window.devicePixelRatio || 1, limits.small ? CONFIG.maxPixelRatioMobile : CONFIG.maxPixelRatio);
    renderer.setPixelRatio(Math.max(1, dpr));
    renderer.setSize(width, height, false);
  }
  if (camera) {
    camera.aspect = width / height;
    camera.fov = width / height < 0.82 ? 64 : 58;
    camera.updateProjectionMatrix();
  }
  const nextTouch = coarsePointer || (hasTouch && !finePointer) || width < 760;
  if (nextTouch !== showTouchUI) showTouchUI = nextTouch;
  if (els.shell) els.shell.classList.toggle('touch-ui', showTouchUI);
  if (joystick.active) {
    joystick.active = false;
    joystick.pointerId = null;
    joystick.x = 0;
    joystick.z = 0;
    els.joystickKnob.style.transform = 'translate(0px, 0px)';
  }
  if (threeReady && game.player) {
    refreshUI();
    syncUI(true);
  }
}
