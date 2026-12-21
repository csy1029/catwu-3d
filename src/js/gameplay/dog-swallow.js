function beginDogSwallow(dog, options) {
  if (!dog || !game.player || game.dogEat) return false;
  const opts = options || {};
  const player = game.player;
  clearInputState();
  game.dogEat = {
    dog,
    elapsed: 0,
    duration: Math.max(0.7, Number(CONFIG.dogSwallowDuration) || 1.35),
    reason: opts.reason || 'dog',
    fromDuel: !!opts.fromDuel,
    playerStartX: player.x,
    playerStartZ: player.z,
    playerElevation: Number(player.elevation) || 0,
    playerJumpY: Number(player.jumpY) || 0,
    playerRootScale: player.root.scale.x || 1,
    playerVisible: player.root.visible,
    playerYaw: player.yaw,
    playerTargetYaw: player.targetYaw,
    dogStartX: dog.x,
    dogStartZ: dog.z,
    dogStartYaw: dog.yaw,
    dogStartState: dog.state,
    dogRootScale: dog.root.scale.x || 1,
    dogHeadRotX: dog.head ? dog.head.rotation.x : 0,
    dogRigRotZ: dog.rig ? dog.rig.rotation.z : 0,
    jawOpen: dog.jaw ? dog.jaw.rotation.x : 0,
    mouthVisible: dog.mouthGroup ? dog.mouthGroup.visible : false,
    bubbleShown: false,
  };
  dog.state = 'eat';
  dog.targetYaw = yawTo(dog.x, dog.z, player.x, player.z);
  player.targetYaw = yawTo(player.x, player.z, dog.x, dog.z);
  player.moving = false;
  player.moveAmount = 0;
  game.nearDog = null;
  game.nearPed = null;
  game.nearCat = null;
  game.nearFood = null;
  game.mode = 'dogEat';
  game.modeTime = 0;
  if (typeof playEatSfx === 'function') playEatSfx();
  refreshUI(true);
  syncUI(true);
  return true;
}

function updateDogSwallow(dt) {
  const de = game.dogEat;
  if (!de || !de.dog || !game.player) return;
  de.elapsed += dt;
  const t = clamp(de.elapsed / de.duration, 0, 1);
  const dog = de.dog;
  const player = game.player;
  const dx = de.playerStartX - de.dogStartX;
  const dz = de.playerStartZ - de.dogStartZ;
  const dist = Math.hypot(dx, dz) || 0.001;
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const targetDistance = Math.max(0.48, Math.min(0.8, Number(CONFIG.dogBiteRange) * 0.55));
  const lunge = easeOutCubic(clamp(t / 0.24, 0, 1));
  const move = Math.max(0, dist - targetDistance) * lunge;
  dog.x = clamp(de.dogStartX + dirX * move, BOUNDS.minX, BOUNDS.maxX);
  dog.z = clamp(de.dogStartZ + dirZ * move, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
  dog.yaw = Math.atan2(player.x - dog.x, player.z - dog.z);
  dog.targetYaw = dog.yaw;
  const mouthX = dog.x + Math.sin(dog.yaw) * 0.98;
  const mouthZ = dog.z + Math.cos(dog.yaw) * 0.98;
  const pull = easeOutCubic(clamp((t - 0.18) / 0.44, 0, 1));
  player.x = clamp(lerp(de.playerStartX, mouthX, pull), BOUNDS.minX, BOUNDS.maxX);
  player.z = clamp(lerp(de.playerStartZ, mouthZ, pull), BOUNDS.minZ, BOUNDS.maxZ);
  player.jumpY = lerp(de.playerJumpY, 1.05, pull);
  const catScale = lerp(1, Math.max(0.06, Number(CONFIG.dogSwallowCatScale) || 0.16), pull);
  player.root.scale.setScalar((de.playerRootScale || 1) * catScale);
  player.root.visible = pull < 0.999;
  const open = easeOutCubic(clamp((t - 0.02) / 0.25, 0, 1));
  const close = easeOutCubic(clamp((t - 0.62) / 0.18, 0, 1));
  if (dog.jaw) dog.jaw.rotation.x = Math.max(0, Number(CONFIG.dogSwallowJawOpen) || 0.95) * open * (1 - close);
  if (dog.mouthGroup) dog.mouthGroup.visible = t > 0.04 && t < 0.8;
  const chewT = clamp((t - 0.78) / 0.22, 0, 1);
  const chewAmp = chewT > 0 ? Math.sin(chewT * Math.PI * 7) * (Number(CONFIG.dogSwallowChew) || 0.12) : 0;
  if (dog.head) dog.head.rotation.x = (de.dogHeadRotX || 0) + chewAmp;
  if (dog.rig) dog.rig.rotation.z = (de.dogRigRotZ || 0) + Math.sin(chewT * Math.PI * 6) * 0.03 * chewT;
  if (t >= 0.78 && !de.bubbleShown) {
    de.bubbleShown = true;
    spawnFloatingText('大狗嚼嚼嚼', dog.x, dog.z, {
      fontSize: 28, scaleX: 2.3, scaleY: 0.68, startY: 2.7, rise: 0.45, duration: 1.1,
    });
  }
  if (t >= 1) finishDogSwallow();
}

function finishDogSwallow() {
  const de = game.dogEat;
  if (!de) return;
  const dog = de.dog;
  const player = game.player;
  game.dogEat = null;
  if (dog) {
    if (dog.jaw) dog.jaw.rotation.x = de.jawOpen || 0;
    if (dog.mouthGroup) dog.mouthGroup.visible = !!de.mouthVisible;
    if (dog.head) dog.head.rotation.x = de.dogHeadRotX || 0;
    if (dog.rig) dog.rig.rotation.z = de.dogRigRotZ || 0;
    if (dog.root) dog.root.scale.setScalar(de.dogRootScale || 1);
    dog.x = de.dogStartX;
    dog.z = de.dogStartZ;
    dog.yaw = de.dogStartYaw;
    dog.targetYaw = de.dogStartYaw;
    dog.state = de.dogStartState || 'retreat';
  }
  if (player) {
    if (player.root) {
      player.root.scale.setScalar(de.playerRootScale || 1);
      player.root.visible = de.playerVisible !== false;
    }
    player.x = de.playerStartX;
    player.z = de.playerStartZ;
    player.elevation = de.playerElevation || 0;
    player.jumpY = de.playerJumpY || 0;
    player.yaw = de.playerYaw;
    player.targetYaw = de.playerTargetYaw;
    player.moving = false;
    player.moveAmount = 0;
  }
  if (getSkillStacks('nineLives') > 0 && game.nineLivesCooldown <= 0) {
    game.hp = Math.min(getMaxHp(), 1);
    game.nineLivesCooldown = SKILL_TUNING.nineLivesCooldown;
    if (dog) scareDog(dog);
    spawnSkillTriggerEffect('nineLives', player.x, player.z);
    showToast('九命发动！从大狗嘴里挣脱并回复 1 点生命', 2.2);
    setMode('playing');
    game.encounterCooldown = Math.max(game.encounterCooldown || 0, CONFIG.encounterCooldown || 0);
    syncUI(true);
    return;
  }
  endGame('dog');
}
