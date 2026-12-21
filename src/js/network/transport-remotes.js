function networkHashName(name) {
  let hash = 0;
  const text = String(name || '');
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

function networkRemoteActionLabel(action) {
  const labels = {
    hiss: '哈气', gum: '嚼糖', eat: '吃', playDead: '装死',
    encounter: '遭遇', duel: '狂点', pvp: '吴一把', dogEat: '被叼',
    levelup: '升级', down: '倒下', trucked: '猫饼', counterTruck: '反杀',
  };
  return labels[action] || '';
}

function networkRemoteLabel(remote) {
  const state = remote.state || {};
  const level = Math.max(1, Math.floor(Number(state.level) || 1));
  const typeId = normalizeCombatTypeValue(state.combatType) || 'balanced';
  const typeDef = COMBAT_TYPE_DEFS[typeId] || COMBAT_TYPE_DEFS.balanced;
  let label = remote.name + ' Lv.' + level + '·' + typeDef.name;
  const actionLabel = networkRemoteActionLabel(state.action);
  if (actionLabel) label += '·' + actionLabel;
  return label;
}

function networkRefreshRemoteNameplate(remote) {
  if (!remote || !remote.root) return;
  const label = networkRemoteLabel(remote);
  if (remote.label === label) return;
  remote.label = label;
  if (remote.nameSprite) {
    if (remote.nameSprite.parent) remote.nameSprite.parent.remove(remote.nameSprite);
    disposeNameSprite(remote.nameSprite);
  }
  remote.nameSprite = makeNameSprite(label, false, { fontSize: 28 });
  remote.nameSprite.scale.set(1.35, 0.405, 1);
  remote.root.add(remote.nameSprite);
}

function networkUpsertRemote(info) {
  if (!info || !info.id || info.id === network.selfId) return null;
  let remote = network.remote.get(info.id);
  if (remote) {
    if (info.name && remote.name !== info.name) {
      remote.name = info.name;
      networkRefreshRemoteNameplate(remote);
    }
    return remote;
  }
  const palette = ROSTER[networkHashName(info.name) % ROSTER.length] || ROSTER[0];
  const model = createCatModel(palette, {
    name: info.name || '猫友',
    isPlayer: false,
    scale: 1.0,
    nameFontSize: 28,
  });
  model.root.visible = false;
  scene.add(model.root);
  remote = {
    id: info.id,
    name: info.name || '猫友',
    label: info.name || '猫友',
    palette,
    root: model.root,
    rig: model.rig,
    nameSprite: model.nameSprite,
    tailGroup: model.tailGroup,
    legPivots: model.legPivots,
    state: null,
    renderX: 0,
    renderZ: 0,
    hasState: false,
    renderYaw: 0,
    phase: networkHashName(info.id) * 0.17,
  };
  network.remote.set(info.id, remote);
  return remote;
}

function networkRemoveRemote(id) {
  const remote = network.remote.get(id);
  if (!remote) return;
  network.remote.delete(id);
  if (remote.nameSprite) disposeNameSprite(remote.nameSprite);
  if (remote.root && remote.root.parent) remote.root.parent.remove(remote.root);
}

function networkClearRemotes() {
  for (const id of Array.from(network.remote.keys())) networkRemoveRemote(id);
}

function networkUpdateRemotePlayers(dt) {
  for (const remote of network.remote.values()) {
    const state = remote.state;
    const visible = !!(state && network.active && game.mode !== 'menu' && game.mode !== 'gameover' &&
      state.areaId === game.areaId && state.location !== 'interior');
    remote.root.visible = visible;
    const distance = state && game.player
      ? Math.hypot((Number(state.x) || 0) - game.player.x, (Number(state.z) || 0) - game.player.z)
      : Infinity;
    const nameDistance = getLimits().small
      ? (Number(CONFIG.networkRemoteNameDistanceMobile) || 18)
      : (Number(CONFIG.networkRemoteNameDistance) || 26);
    remote.nameplateVisible = !!visible && game.mode !== 'encounter' &&
      game.mode !== 'duel' && distance <= nameDistance;
    remote.nameplateDistance = distance;
    remote.nameplateLimit = nameDistance;
    if (remote.nameSprite) remote.nameSprite.visible = remote.nameplateVisible;
    if (!visible) continue;
    if (!remote.hasState) {
      remote.renderX = Number(state.x) || 0;
      remote.renderZ = Number(state.z) || 0;
      remote.renderYaw = Number(state.yaw) || 0;
      remote.hasState = true;
    } else {
      const k = 1 - Math.exp(-18 * dt);
      remote.renderX += ((Number(state.x) || 0) - remote.renderX) * k;
      remote.renderZ += ((Number(state.z) || 0) - remote.renderZ) * k;
      remote.renderYaw = angleLerp(remote.renderYaw, Number(state.yaw) || 0, k);
    }
    const remoteHitOffset = getHitVisualOffset(remote);
    remote.root.position.set(remote.renderX + remoteHitOffset.x, Number(state.elevation) || 0, remote.renderZ + remoteHitOffset.z);
    remote.root.rotation.y = remote.renderYaw;
    remote.root.rotation.z = remoteHitOffset.rot;
    const moving = !!state.moving;
    const action = state.action || '';
    const swingAmp = (action === 'duel' || action === 'pvp') ? 0.46 : (moving ? 0.28 : 0.035);
    const swing = Math.sin(game.clock * 7 + remote.phase) * swingAmp;
    if (remote.legPivots) {
      for (let i = 0; i < remote.legPivots.length; i++) {
        remote.legPivots[i].rotation.x = swing * (i === 0 || i === 3 ? 1 : -1);
      }
    }
    if (remote.rig) {
      remote.rig.rotation.z = action === 'playDead' ? 1.2 : 0;
      remote.rig.position.y = action === 'playDead'
        ? 0.12
        : Math.abs(Math.sin(game.clock * 2.2 + remote.phase)) * (moving ? 0.036 : 0.014);
    }
  }
}

