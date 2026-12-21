function networkApplyWelcome(message) {
  const wasReconnecting = network.reconnecting;
  network.active = true;
  network.connecting = false;
  network.reconnecting = false;
  network.reconnectAttempts = 0;
  network.resumeToken = message.resumeToken || network.resumeToken || '';
  network.lastStateKey = '';
  network.lastStateSentAt = 0;
  network.room = networkNormalizeRoom(message.room || network.room);
  network.selfId = message.selfId || network.selfId;
  network.hostId = message.hostId || network.hostId || network.selfId;
  network.peers.clear();
  networkClearRemotes();
  const peers = Array.isArray(message.peers) ? message.peers : [];
  for (const peer of peers) {
    if (!peer || !peer.id || peer.id === network.selfId) continue;
    const info = { id: peer.id, name: peer.name || '猫友' };
    network.peers.set(info.id, info);
    networkUpsertRemote(info);
  }
  networkSetStatus('已连接房间 ' + network.room + '（' + networkTransportLabel() + '）');
  networkUpdateHud();
  networkStartHeartbeat();
  if (world.shared && network.role !== 'host' && world.authority) worldDemoteAuthority();
  if (world.shared && !world.authority) worldRequestSnapshot();
  if (wasReconnecting) {
    networkSetStatus('已重新连接房间 ' + network.room + '（' + networkTransportLabel() + '）');
    showToast('已重新连接房间：' + network.room, 1.6);
  }
}

function networkHandleRemoteState(from, state) {
  if (!network.active) return;
  if (!from || from === network.selfId || !state) return;
  let info = network.peers.get(from);
  if (!info) {
    info = { id: from, name: state.name || '猫友' };
    network.peers.set(from, info);
  } else if (state.name) {
    info.name = state.name;
  }
  const remote = networkUpsertRemote(info);
  if (remote) {
    remote.state = state;
    networkRefreshRemoteNameplate(remote);
  }
  networkUpdateHud();
}

function networkHandleMessage(message) {
  if (!message || typeof message !== 'object') return;
  if (message.t !== 'welcome' && !network.active) return;
  network.lastMessageAt = performance.now();
  if (message.t === 'welcome') {
    networkApplyWelcome(message);
  } else if (message.t === 'peer-join') {
    if (message.peer && message.peer.id && message.peer.id !== network.selfId) {
      const info = { id: message.peer.id, name: message.peer.name || '猫友' };
      network.peers.set(info.id, info);
      networkUpsertRemote(info);
      networkUpdateHud();
      if (world.authority) worldSendSnapshot();
    }
  } else if (message.t === 'peer-leave') {
    if (message.id) {
      network.peers.delete(message.id);
      networkRemoveRemote(message.id);
      pvpHandleOpponentLeft(message.id);
      networkUpdateHud();
    }
  } else if (message.t === 'state') {
    networkHandleRemoteState(message.from, message.state);
  } else if (message.t === 'pvp') {
    networkHandlePvpMessage(message);
  } else if (message.t === 'world') {
    worldHandleNetworkMessage(message);
  } else if (message.t === 'host') {
    if (message.hostId) {
      const changed = network.hostId && network.hostId !== message.hostId;
      network.hostId = message.hostId;
      if (network.kind === 'websocket') {
        network.role = message.hostId === network.selfId ? 'host' : 'client';
      }
      if (changed) {
        networkSetStatus(message.hostId === network.selfId
          ? '原房主离开，你已成为新房主'
          : '房主已迁移，房间继续');
      }
      if (world.shared) {
        if (message.hostId === network.selfId) worldPromoteAuthority();
        else if (world.authority) worldDemoteAuthority();
      }
    }
  } else if (message.t === 'hb') {
    return;
  } else if (message.t === 'error') {
    const text = message.message || message.code || '联机错误';
    networkSetStatus(text);
    showToast('联机：' + text, 1.8);
  }
}

function networkSendRaw(message) {
  if (!message) return false;
  if (network.kind === 'websocket') {
    if (network.ws && network.ws.readyState === 1) {
      network.ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }
  if (network.kind === 'peerjs' || network.kind === 'mqtt') {
    if (network.role === 'host') {
      return networkBroadcastPeer(message, null);
    }
    if (network.parentConn && network.parentConn.open) {
      network.parentConn.send(message);
      return true;
    }
  }
  return false;
}

function networkBroadcastPeer(message, exceptConn) {
  if (network.kind === 'mqtt' && network.role === 'host') {
    return networkMqttHostBroadcast(message, exceptConn);
  }
  let sent = false;
  for (const conn of network.connections.values()) {
    if (!conn || conn === exceptConn || !conn.open) continue;
    try {
      conn.send(message);
      sent = true;
    } catch (error) { /* ignore broken peer */ }
  }
  return sent;
}

function networkStateKey(state) {
  const q = (value, digits) => Math.round(Number(value || 0) * Math.pow(10, digits || 2)) / Math.pow(10, digits || 2);
  return [
    q(state.x, 2), q(state.z, 2), q(state.yaw, 2), q(state.elevation, 2),
    state.areaId || '', state.location || '', state.roofId || '',
    state.mode || '', state.action || '', state.moving ? 1 : 0,
    q(state.moveAmount, 2), state.level || 1, state.combatType || '',
    q(state.hp, 1), q(state.score, 0), state.name || '',
  ].join('|');
}

function networkSendState(force) {
  if (!network.active) return;
  const state = networkSelfState();
  if (!state) return;
  const key = networkStateKey(state);
  const now = performance.now();
  if (!force && key === network.lastStateKey && now - network.lastStateSentAt < 1000) {
    network.stateSkippedCount = (network.stateSkippedCount || 0) + 1;
    return;
  }
  network.lastStateKey = key;
  network.lastStateSentAt = now;
  network.stateSentCount = (network.stateSentCount || 0) + 1;
  networkSendRaw({ t: 'state', from: network.selfId, state });
}

function networkSendPvp(action, data, to) {
  if (!network.active) return false;
  const message = {
    t: 'pvp',
    from: network.selfId,
    to: String(to || game.pvp.opponentId || '').slice(0, 32),
    action: String(action || '').slice(0, 32),
    data: data && typeof data === 'object' ? data : {},
  };
  return networkSendRaw(message);
}

function networkHandleHostData(conn, message) {
  if (!message || typeof message !== 'object') return;
  if (message.t === 'join') {
    const id = String(message.id || '').slice(0, 32);
    if (network.peers.size >= Math.max(1, Number(CONFIG.networkMaxPlayers) || 4)) {
      try { conn.send({ t: 'error', code: 'room-full', message: '房间已满' }); } catch (error) { /* ignore */ }
      setTimeout(() => { try { conn.close(); } catch (error) { /* ignore */ } }, 50);
      return;
    }
    if (!id || network.peers.has(id)) {
      try { conn.send({ t: 'error', code: 'duplicate-id', message: '玩家 ID 重复' }); } catch (error) { /* ignore */ }
      return;
    }
    const name = String(message.name || '猫友').slice(0, 12);
    const hostPeer = { id: network.selfId, name: network.selfName };
    const existing = Array.from(network.peers.values()).map((peer) => ({ id: peer.id, name: peer.name }));
    try {
      conn.send({
        t: 'welcome',
        room: network.room,
        selfId: id,
        hostId: network.selfId,
        peers: [hostPeer].concat(existing),
      });
    } catch (error) { /* ignore */ }
    const info = { id, name, conn };
    network.peers.set(id, info);
    networkUpsertRemote(info);
    networkBroadcastPeer({ t: 'peer-join', peer: { id, name } }, conn);
    networkUpdateHud();
    worldSendSnapshot();
  } else if (message.t === 'state') {
    networkHandleRemoteState(message.from, message.state);
    networkBroadcastPeer(message, conn);
  } else if (message.t === 'pvp') {
    const fromId = networkPeerIdForConn(conn);
    if (!fromId || !message.action) return;
    const relay = {
      t: 'pvp',
      from: fromId,
      to: String(message.to || '').slice(0, 32),
      action: String(message.action).slice(0, 32),
      data: message.data && typeof message.data === 'object' ? message.data : {},
    };
    networkHandlePvpMessage(relay);
    networkBroadcastPeer(relay, conn);
  } else if (message.t === 'world') {
    const fromId = networkPeerIdForConn(conn);
    if (fromId) worldHandleRequest(message, fromId);
  } else if (message.t === 'leave') {
    networkHandlePeerClose(conn);
  }
}

function networkPeerIdForConn(conn) {
  for (const [id, peer] of network.peers.entries()) {
    if (peer && peer.conn === conn) return id;
  }
  return '';
}

function networkHandlePeerClose(conn) {
  let leaving = null;
  for (const [id, peer] of Array.from(network.peers.entries())) {
    if (peer.conn === conn) {
      leaving = { id, name: peer.name };
      network.peers.delete(id);
      networkRemoveRemote(id);
      break;
    }
  }
  network.connections.delete(conn.peer);
  if (leaving) {
    networkBroadcastPeer({ t: 'peer-leave', id: leaving.id }, conn);
    pvpHandleOpponentLeft(leaving.id);
  }
  networkUpdateHud();
}

function networkAttachPeerHostConnection(conn) {
  network.connections.set(conn.peer, conn);
  conn.on('data', (message) => networkHandleHostData(conn, message));
  conn.on('close', () => networkHandlePeerClose(conn));
  conn.on('error', () => networkHandlePeerClose(conn));
}

function networkAttachWebSocket(ws, mode, room, name, resumeToken) {
  network.ws = ws;
  network.kind = 'websocket';
  network.role = mode === 'create' ? 'host' : 'client';
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    timer = setTimeout(() => {
      try { ws.close(); } catch (error) { /* ignore */ }
      finish(reject, Object.assign(new Error('WebSocket 超时'), { code: 'timeout' }));
    }, Math.max(300, Number(CONFIG.networkWsTimeoutMs) || 1500));
    ws.onopen = () => {
      try {
        ws.send(JSON.stringify({
          v: 1,
          t: mode === 'create' ? 'create' : (mode === 'resume' ? 'resume' : 'join'),
          room,
          id: network.selfId,
          name,
          token: mode === 'resume' ? String(resumeToken || '') : undefined,
        }));
      } catch (error) {
        finish(reject, Object.assign(new Error('发送失败'), { code: 'send-failed' }));
      }
    };
    ws.onmessage = (event) => {
      let message = null;
      try { message = JSON.parse(event.data); } catch (error) { return; }
      if (message.t === 'welcome') {
        networkApplyWelcome(message);
        finish(resolve, message);
      } else if (message.t === 'error' && !network.active) {
        finish(reject, Object.assign(new Error(message.message || message.code || '联机失败'), { code: message.code || 'server-error' }));
      } else {
        networkHandleMessage(message);
      }
    };
    ws.onerror = () => {
      if (!settled) {
        finish(reject, Object.assign(new Error('WebSocket 服务器不可用'), { code: 'connection-failed' }));
      }
    };
    ws.onclose = () => {
      if (!settled) {
        finish(reject, Object.assign(new Error('WebSocket 连接关闭'), { code: 'connection-closed' }));
      } else if (network.active && network.kind === 'websocket') {
        networkHandleDisconnect('WebSocket 连接断开');
      }
    };
  });
}
