function networkConnectWebSocket(mode, room, name, resumeToken) {
  network.selfId = network.selfId || networkMakeId();
  network.selfName = name;
  network.manualClose = false;
  const url = networkWsUrl();
  if (!url) return Promise.reject(Object.assign(new Error('未配置 WebSocket 服务器'), { code: 'ws-not-configured' }));
  if (location.protocol === 'https:' && /^ws:/i.test(url)) {
    return Promise.reject(Object.assign(new Error('HTTPS 页面不能连接明文 ws:// 服务器'), { code: 'insecure-ws' }));
  }
  const ws = new WebSocket(url);
  return networkAttachWebSocket(ws, mode, room, name, resumeToken);
}

function networkConnectPeerHost(room, name) {
  if (typeof window.Peer !== 'function') {
    return Promise.reject(Object.assign(new Error('PeerJS 未加载'), { code: 'peerjs-missing' }));
  }
  return new Promise((resolve, reject) => {
    network.kind = 'peerjs';
    network.role = 'host';
    network.manualClose = false;
    const peerId = CONFIG.networkPeerPrefix + room;
    const peer = new Peer(peerId, Object.assign({ debug: 0 }, CONFIG.networkPeerOptions || {}));
    network.peer = peer;
    let settled = false;
    let timer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    timer = setTimeout(() => {
      try { peer.destroy(); } catch (error) { /* ignore */ }
      finish(reject, Object.assign(new Error('PeerJS 超时'), { code: 'peer-timeout' }));
    }, 9000);
    peer.on('connection', (conn) => networkAttachPeerHostConnection(conn));
    peer.on('open', () => {
      network.active = true;
      network.connecting = false;
      network.room = room;
      network.hostId = network.selfId;
      network.peers.clear();
      networkClearRemotes();
      networkSetStatus('已创建 PeerJS 房间 ' + room + '，等待猫友加入');
      networkUpdateHud();
      finish(resolve, true);
    });
    peer.on('error', (error) => {
      const code = error && error.type ? error.type : 'peer-error';
      if (!settled) {
        try { peer.destroy(); } catch (destroyError) { /* ignore */ }
        finish(reject, Object.assign(new Error(error && error.message ? error.message : 'PeerJS 连接失败'), { code }));
      } else if (network.active) {
        networkHandleDisconnect('PeerJS 连接异常');
      }
    });
  });
}

function networkConnectPeerClient(room, name) {
  if (typeof window.Peer !== 'function') {
    return Promise.reject(Object.assign(new Error('PeerJS 未加载'), { code: 'peerjs-missing' }));
  }
  return new Promise((resolve, reject) => {
    network.kind = 'peerjs';
    network.role = 'client';
    network.manualClose = false;
    const peer = new Peer(Object.assign({ debug: 0 }, CONFIG.networkPeerOptions || {}));
    network.peer = peer;
    let settled = false;
    let timer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    timer = setTimeout(() => {
      try { peer.destroy(); } catch (error) { /* ignore */ }
      finish(reject, Object.assign(new Error('PeerJS 超时'), { code: 'peer-timeout' }));
    }, 12000);
    peer.on('open', () => {
      const conn = peer.connect(CONFIG.networkPeerPrefix + room, { reliable: true });
      network.parentConn = conn;
      conn.on('open', () => {
        try { conn.send({ t: 'join', id: network.selfId, name }); } catch (error) { /* ignore */ }
      });
      conn.on('data', (message) => {
        if (!message || typeof message !== 'object') return;
        if (message.t === 'welcome') {
          networkApplyWelcome(message);
          finish(resolve, message);
        } else if (message.t === 'error' && !settled) {
          finish(reject, Object.assign(new Error(message.message || message.code || '联机失败'), { code: message.code || 'peer-error' }));
        } else {
          networkHandleMessage(message);
        }
      });
      conn.on('close', () => {
        if (!settled) finish(reject, Object.assign(new Error('房间不存在或房主已离开'), { code: 'peer-closed' }));
        else if (network.active) networkHandleDisconnect('PeerJS 连接断开');
      });
      conn.on('error', () => {
        if (!settled) finish(reject, Object.assign(new Error('PeerJS 连接失败'), { code: 'peer-error' }));
      });
    });
    peer.on('error', (error) => {
      const code = error && error.type ? error.type : 'peer-error';
      if (!settled) {
        try { peer.destroy(); } catch (destroyError) { /* ignore */ }
        finish(reject, Object.assign(new Error(error && error.message ? error.message : 'PeerJS 连接失败'), { code }));
      } else if (network.active) {
        networkHandleDisconnect('PeerJS 连接异常');
      }
    });
  });
}

function networkSendLeave() {
  if (network.kind === 'websocket' && network.ws && network.ws.readyState === 1) {
    try { network.ws.send(JSON.stringify({ t: 'leave' })); } catch (error) { /* ignore */ }
  } else if (network.kind === 'mqtt') {
    networkMqttSendLeave();
  } else if (network.role === 'client' && network.parentConn && network.parentConn.open) {
    try { network.parentConn.send({ t: 'leave' }); } catch (error) { /* ignore */ }
  } else if (network.role === 'host') {
    networkBroadcastPeer({ t: 'peer-leave', id: network.selfId });
  }
}

function networkCloseTransports() {
  network.manualClose = true;
  networkStopHeartbeat();
  networkStopReconnect();
  for (const conn of network.connections.values()) {
    try { conn.close(); } catch (error) { /* ignore */ }
  }
  network.connections.clear();
  if (network.parentConn) {
    try { network.parentConn.close(); } catch (error) { /* ignore */ }
    network.parentConn = null;
  }
  if (network.peer) {
    try { network.peer.destroy(); } catch (error) { /* ignore */ }
    network.peer = null;
  }
  if (network.ws) {
    try { network.ws.close(); } catch (error) { /* ignore */ }
    network.ws = null;
  }
  const mqttClient = network.mqttClient;
  network.mqttClient = null;
  const mqttGraceful = !!network.mqttLeavePending;
  network.mqttLeavePending = false;
  if (mqttClient) {
    const endMqtt = () => {
      try { mqttClient.end(true); } catch (error) { /* ignore */ }
    };
    // 先让 leave / host-left 通过连接队列发出；随后结束连接并由 broker 的
    // Last Will 兜底清理残留的房主/成员状态。
    if (mqttGraceful) window.setTimeout(endMqtt, 180);
    else endMqtt();
  }
  network.mqttTopics = null;
  network.mqttChannel = '';
  networkMqttResetQueue();
}

function networkResetSession() {
  pvpHandleNetworkLost();
  worldEndSession();
  network.active = false;
  network.connecting = false;
  network.lastStateKey = '';
  network.lastStateSentAt = 0;
  network.stateSentCount = 0;
  network.stateSkippedCount = 0;
  network.reconnecting = false;
  network.reconnectAttempts = 0;
  network.resumeToken = '';
  networkStopReconnect();
  network.kind = '';
  network.role = '';
  network.room = '';
  network.selfId = '';
  network.hostId = '';
  network.peers.clear();
  networkClearRemotes();
  networkCloseTransports();
  network.manualClose = false;
  network.uiOpen = false;
  networkUpdateHud();
}

function networkFinalDisconnect(message) {
  const text = message || '联机连接已断开';
  pvpHandleNetworkLost();
  if (world.shared) {
    world.shared = false;
    world.authority = false;
    world.started = false;
    world.snapshotBuffer = null;
    world.pendingSnapshot = null;
    game.rng = Math.random;
  }
  network.reconnecting = false;
  network.connecting = false;
  network.reconnectAttempts = 0;
  network.resumeToken = '';
  networkStopReconnect();
  network.active = false;
  network.kind = '';
  network.role = '';
  network.room = '';
  network.selfId = '';
  network.hostId = '';
  network.peers.clear();
  networkClearRemotes();
  networkCloseTransports();
  networkSetStatus(text + '；继续单机游玩');
  showToast(text + '，继续单机游玩', 1.8);
  networkUpdateHud();
}

function networkReconnectAttempt() {
  if (!network.reconnecting) return;
  const maxAttempts = Math.max(0, Math.floor(Number(CONFIG.networkReconnectAttempts) || 0));
  if (network.reconnectAttempts >= maxAttempts) {
    network.reconnecting = false;
    networkFinalDisconnect('重连失败');
    return;
  }
  network.reconnectAttempts += 1;
  const attempt = network.reconnectAttempts;
  const delay = Math.max(100, Number(CONFIG.networkReconnectDelayMs) || 800) * attempt;
  networkSetStatus('连接断开，正在重连（' + attempt + '/' + maxAttempts + '）…');
  network.reconnectTimer = window.setTimeout(async () => {
    network.reconnectTimer = null;
    if (!network.reconnecting) return;
    network.connecting = true;
    network.manualClose = false;
    try {
      await networkConnectWebSocket('resume', network.room, network.selfName, network.resumeToken);
      network.connecting = false;
    } catch (error) {
      network.connecting = false;
      if (network.reconnecting) networkReconnectAttempt();
    }
  }, delay);
}

function networkScheduleReconnect(message) {
  if (network.reconnecting) return;
  const maxAttempts = Math.max(0, Math.floor(Number(CONFIG.networkReconnectAttempts) || 0));
  if (network.kind !== 'websocket' || !network.room || !network.resumeToken || maxAttempts <= 0) {
    networkFinalDisconnect(message);
    return;
  }
  network.reconnecting = true;
  network.reconnectAttempts = 0;
  network.active = false;
  pvpHandleNetworkLost();
  network.peers.clear();
  networkClearRemotes();
  networkCloseTransports();
  network.manualClose = false;
  networkSetStatus('连接断开，正在重连…');
  showToast((message || '联机连接断开') + '，正在重连…', 1.4);
  networkUpdateHud();
  networkReconnectAttempt();
}

function networkHandleDisconnect(message) {
  if (network.manualClose || network.connecting || network.reconnecting) return;
  if (network.kind === 'websocket' && network.room && network.resumeToken) {
    networkScheduleReconnect(message);
    return;
  }
  networkFinalDisconnect(message);
}

function networkLeaveRoom(resetToMenu) {
  if (!network.active && !network.connecting && !network.reconnecting) return;
  networkSendLeave();
  network.manualClose = true;
  network.connecting = false;
  const wasActive = network.active || network.reconnecting;
  networkResetSession();
  networkSetStatus('已离开房间，可重新创建或加入。');
  if (resetToMenu && wasActive) {
    resetGameState('menu');
  }
  networkSetBusy(false);
}

function networkOpenScreen() {
  if (network.reconnecting) {
    networkSetStatus('正在重连房间，请稍候…');
    return;
  }
  if (!network.active && !network.connecting) {
    if (!CONFIG.networkEnabled || CONFIG.networkMode === 'offline') {
      networkSetStatus('联机已关闭：当前为单机模式。');
      networkUpdateEndpointText();
      return;
    }
    network.uiOpen = true;
    if (els.startScreen) els.startScreen.hidden = true;
    if (els.multiplayerScreen) els.multiplayerScreen.hidden = false;
    networkSetStatus('静态站会尝试公共 MQTT 中继，失败后回退 PeerJS，再失败仍可单机。');
    networkUpdateEndpointText();
    networkSetBusy(false);
  }
}

function networkCloseScreen() {
  if (network.connecting) return;
  network.uiOpen = false;
  if (els.multiplayerScreen) els.multiplayerScreen.hidden = true;
  if (els.startScreen && game.mode === 'menu') els.startScreen.hidden = false;
}

async function networkCreateRoom() {
  if (network.active || network.connecting || network.reconnecting) return false;
  if (!CONFIG.networkEnabled || CONFIG.networkMode === 'offline') {
    networkSetStatus('创建失败：联机已关闭，当前为单机模式。');
    return false;
  }
  network.connecting = true;
  networkSetBusy(true);
  network.selfId = networkMakeId();
  network.selfName = networkGetName();
  const typed = networkNormalizeRoom(els.multiplayerRoom ? els.multiplayerRoom.value : '');
  const room = typed || networkGenerateRoom();
  if (room.length < 4) {
    network.connecting = false;
    networkSetBusy(false);
    networkSetStatus('创建失败：房间码至少 4 位（可留空自动生成）。');
    return false;
  }
  if (els.multiplayerRoom) els.multiplayerRoom.value = room;
  const wantMqtt = networkShouldTryMqtt();
  networkSetStatus(wantMqtt
    ? '正在连接公共 MQTT 中继…'
    : (CONFIG.networkMode === 'webrtc' || CONFIG.networkMode === 'mqtt'
      ? '正在使用 PeerJS/WebRTC…'
      : '正在尝试 WebSocket 服务器…'));
  let wsError = null;
  if (await networkHasWsServer()) {
    try {
      await networkConnectWebSocket('create', room, network.selfName);
    } catch (error) {
      wsError = error;
      networkCloseTransports();
      network.active = false;
      network.connecting = true;
    }
  }
  if (!network.active) {
    if (wsError && /^(room-|duplicate-|bad-room|already-in-room|origin-not-allowed|rate-limited)/.test(String(wsError.code || ''))) {
      network.connecting = false;
      networkSetBusy(false);
      networkSetStatus('创建失败：' + (wsError.message || wsError.code || '服务器拒绝') + '。');
      return false;
    }
    let mqttError = null;
    if (wantMqtt) {
      networkSetStatus('正在加载公共 MQTT 组件…');
      try {
        await networkEnsureMqtt();
        networkSetStatus('正在连接公共 MQTT 中继…');
        await networkConnectMqttHost(room, network.selfName);
      } catch (error) {
        mqttError = error;
        networkCloseTransports();
        network.active = false;
        network.connecting = true;
      }
      if (mqttError && networkMqttFatalError(mqttError)) {
        network.connecting = false;
        networkSetBusy(false);
        networkSetStatus('创建失败：' + (mqttError.message || mqttError.code || '房间已存在') + '。');
        return false;
      }
    }
    if (!network.active) {
      networkSetStatus(mqttError
        ? 'MQTT 中继不可用，正在回退 PeerJS/WebRTC…'
        : '正在使用 PeerJS/WebRTC…');
      try {
        await networkEnsurePeerJs();
        await networkConnectPeerHost(room, network.selfName);
      } catch (error) {
        network.connecting = false;
        networkSetBusy(false);
        networkSetStatus('联机失败：' + (error && error.message ? error.message : '无法连接') + '。单机仍可使用。');
        networkResetSession();
        return false;
      }
    }
  }
  network.connecting = false;
  networkSetBusy(false);
  network.uiOpen = false;
  if (els.multiplayerScreen) els.multiplayerScreen.hidden = true;
  if (els.multiplayerRoom) els.multiplayerRoom.value = room;
  startGame();
  networkUpdateHud();
  showToast('已创建房间：' + room + '（' + networkTransportLabel() + '）', 1.8);
  return true;
}

async function networkJoinRoom() {
  if (network.active || network.connecting || network.reconnecting) return false;
  if (!CONFIG.networkEnabled || CONFIG.networkMode === 'offline') {
    networkSetStatus('加入失败：联机已关闭，当前为单机模式。');
    return false;
  }
  const room = networkNormalizeRoom(els.multiplayerRoom ? els.multiplayerRoom.value : '');
  if (!room || room.length < 4) {
    networkSetStatus('加入失败：请输入房主分享的房间码。');
    return false;
  }
  network.connecting = true;
  networkSetBusy(true);
  network.selfId = networkMakeId();
  network.selfName = networkGetName();
  const wantMqtt = networkShouldTryMqtt();
  networkSetStatus(wantMqtt
    ? '正在连接公共 MQTT 中继…'
    : (CONFIG.networkMode === 'webrtc' || CONFIG.networkMode === 'mqtt'
      ? '正在使用 PeerJS/WebRTC…'
      : '正在尝试 WebSocket 服务器…'));
  let wsError = null;
  const wsAvailable = await networkHasWsServer();
  if (wsAvailable) {
    try {
      await networkConnectWebSocket('join', room, network.selfName);
    } catch (error) {
      wsError = error;
      networkCloseTransports();
      network.active = false;
      network.connecting = true;
    }
  }
  if (!network.active) {
    if (wsError && /^(room-|duplicate-|bad-room|already-in-room|origin-not-allowed|rate-limited)/.test(String(wsError.code || ''))) {
      network.connecting = false;
      networkSetBusy(false);
      networkSetStatus('加入失败：' + (wsError.message || wsError.code || '服务器拒绝') + '。');
      return false;
    }
    let mqttError = null;
    if (wantMqtt) {
      networkSetStatus('正在加载公共 MQTT 组件…');
      try {
        await networkEnsureMqtt();
        networkSetStatus('正在连接公共 MQTT 中继…');
        await networkConnectMqttClient(room, network.selfName);
      } catch (error) {
        mqttError = error;
        networkCloseTransports();
        network.active = false;
        network.connecting = true;
      }
      if (mqttError && networkMqttFatalError(mqttError)) {
        network.connecting = false;
        networkSetBusy(false);
        networkSetStatus('加入失败：' + (mqttError.message || mqttError.code || '房间拒绝加入') + '。');
        return false;
      }
    }
    if (!network.active) {
      networkSetStatus(mqttError
        ? 'MQTT 中继不可用，正在回退 PeerJS/WebRTC…'
        : '正在使用 PeerJS/WebRTC…');
      try {
        await networkEnsurePeerJs();
        await networkConnectPeerClient(room, network.selfName);
      } catch (error) {
        network.connecting = false;
        networkSetBusy(false);
        networkSetStatus('加入失败：' + (error && error.message ? error.message : '房间不存在或无法连接') + '。');
        networkResetSession();
        return false;
      }
    }
  }
  network.connecting = false;
  networkSetBusy(false);
  network.uiOpen = false;
  if (els.multiplayerScreen) els.multiplayerScreen.hidden = true;
  startGame();
  networkUpdateHud();
  showToast('已加入房间：' + network.room + '（' + networkTransportLabel() + '）', 1.8);
  return true;
}
