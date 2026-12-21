// ============================================================
// 公共 MQTT over WebSocket 中继（无需账号 / 信用卡）
// 房主浏览器 = 房间服务端；访客经 up 发消息，房主经 c/<channel> 转发。
// 不使用 MQTT retained 消息，以兼容关闭了 retain 的公共 broker。
// ============================================================

function networkMqttOptions() {
  const raw = CONFIG.networkMqttOptions || {};
  const numberOr = (value, fallback, min, max) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  return {
    brokerUrl: String(raw.brokerUrl || 'wss://broker.emqx.io:8084/mqtt').trim(),
    topicPrefix: networkMqttSanitizePrefix(raw.topicPrefix || 'catwu3d/v1'),
    keepalive: Math.round(numberOr(raw.keepalive, 30, 5, 300)),
    connectTimeoutMs: Math.round(numberOr(raw.connectTimeoutMs, 8000, 1500, 30000)),
    connectAttempts: Math.round(numberOr(raw.connectAttempts, 2, 1, 4)),
    claimWaitMs: Math.round(numberOr(raw.claimWaitMs, 900, 100, 5000)),
    joinTimeoutMs: Math.round(numberOr(raw.joinTimeoutMs, 5000, 1000, 30000)),
    batchMs: Math.round(numberOr(raw.batchMs, 200, 40, 2000)),
    batchMaxBytes: Math.round(numberOr(raw.batchMaxBytes, 20000, 10000, 100000)),
    broadcastHz: Math.round(numberOr(raw.broadcastHz, 4, 1, 20)),
  };
}

function networkMqttFailure(message, code) {
  return Object.assign(new Error(message || code || 'MQTT 连接失败'), { code: code || 'mqtt-error' });
}

function networkMqttFatalError(error) {
  const code = String(error && error.code || '');
  return /^(mqtt-room-exists|room-full|duplicate-|bad-room|already-in-room)/.test(code);
}

function networkMqttAvailable() {
  return !!(window.mqtt && typeof window.mqtt.connect === 'function');
}

function networkMqttSanitizePrefix(value) {
  const cleaned = String(value || '')
    .trim()
    .replace(/[#+\s]/g, '')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+|\/+$/g, '');
  return cleaned || 'catwu3d/v1';
}

function networkMqttTopics(room) {
  const base = networkMqttOptions().topicPrefix + '/' + networkNormalizeRoom(room);
  return {
    base,
    ctl: base + '/ctl',
    up: base + '/up',
    down: base + '/down',
    guestBase: base + '/c/',
  };
}

function networkMqttMakeChannel(prefix) {
  return String(prefix || 'g') + Math.random().toString(36).slice(2, 10) +
    Date.now().toString(36).slice(-4);
}

function networkMqttValidChannel(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{3,48}$/.test(value);
}

function networkMqttMessageFromPayload(payload) {
  if (payload == null) return null;
  let text = '';
  try {
    let bytes = null;
    if (payload instanceof Uint8Array) bytes = payload;
    else if (payload instanceof ArrayBuffer) bytes = new Uint8Array(payload);
    if (bytes && bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (!window.pako || typeof window.pako.ungzip !== 'function') return null;
      text = window.pako.ungzip(bytes, { to: 'string' });
    } else if (typeof payload === 'string') {
      text = payload;
    } else if (bytes) {
      text = new TextDecoder().decode(bytes);
    } else {
      text = String(payload);
    }
  } catch (error) {
    return null;
  }
  if (!text) return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : null;
  } catch (error) {
    return null;
  }
}

function networkMqttConnectCore(options, will) {
  return new Promise((resolve, reject) => {
    if (!networkMqttAvailable()) {
      reject(networkMqttFailure('MQTT.js 未加载', 'mqtt-missing'));
      return;
    }
    if (location.protocol === 'https:' && /^ws:/i.test(options.brokerUrl)) {
      reject(networkMqttFailure('HTTPS 页面不能连接明文 ws:// 中继', 'mqtt-insecure'));
      return;
    }
    let client = null;
    let settled = false;
    let timer = null;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    try {
      const mqttOptions = {
        clean: true,
        connectTimeout: options.connectTimeoutMs,
        keepalive: options.keepalive,
        reconnectPeriod: 0,
        protocolVersion: 4,
      };
      if (will) mqttOptions.will = will;
      client = window.mqtt.connect(options.brokerUrl, mqttOptions);
    } catch (error) {
      reject(networkMqttFailure(error && error.message ? error.message : 'MQTT 连接失败', 'mqtt-connect-failed'));
      return;
    }
    client.on('error', (error) => {
      if (settled) return;
      finish(networkMqttFailure(error && error.message ? error.message : 'MQTT 连接失败', 'mqtt-connect-failed'));
      try { client.end(true); } catch (endError) { /* ignore */ }
    });
    client.once('connect', () => finish(null, client));
    client.once('close', () => {
      if (!settled) finish(networkMqttFailure('MQTT 连接关闭', 'mqtt-closed'));
    });
    timer = window.setTimeout(() => {
      finish(networkMqttFailure('MQTT 连接超时', 'mqtt-connect-timeout'));
      try { client.end(true); } catch (error) { /* ignore */ }
    }, options.connectTimeoutMs + 1500);
  });
}

async function networkMqttConnectWithRetry(options, will) {
  const attempts = Math.max(1, Math.min(4, Number(options.connectAttempts) || 1));
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await networkMqttConnectCore(options, will);
    } catch (error) {
      lastError = error;
      const code = String(error && error.code || '');
      if (code === 'mqtt-missing' || code === 'mqtt-insecure') break;
      if (attempt + 1 < attempts) {
        await new Promise((resolve) => window.setTimeout(resolve, 400 + attempt * 400));
      }
    }
  }
  throw lastError || networkMqttFailure('MQTT 连接失败', 'mqtt-connect-failed');
}

function networkMqttSubscribe(client, topics) {
  const list = Array.isArray(topics) ? topics : [topics];
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      reject(networkMqttFailure('MQTT 订阅超时', 'mqtt-subscribe-timeout'));
    }, 5000);
    try {
      client.subscribe(list, { qos: 1 }, (error, granted) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        if (error) {
          reject(networkMqttFailure('MQTT 订阅失败', 'mqtt-subscribe-failed'));
          return;
        }
        if (Array.isArray(granted) && granted.some((item) => item && item.qos === 128)) {
          reject(networkMqttFailure('MQTT 订阅被拒绝', 'mqtt-subscribe-denied'));
          return;
        }
        resolve();
      });
    } catch (error) {
      if (!done) {
        done = true;
        window.clearTimeout(timer);
        reject(networkMqttFailure('MQTT 订阅失败', 'mqtt-subscribe-failed'));
      }
    }
  });
}

function networkMqttPublish(client, topic, message, options) {
  if (!client || !topic || !client.connected) return false;
  let payload;
  try {
    if (typeof message === 'string' || message instanceof Uint8Array || message instanceof ArrayBuffer) {
      payload = message;
    } else {
      payload = JSON.stringify(message);
    }
  } catch (error) {
    return false;
  }
  try {
    client.publish(topic, payload, Object.assign({ qos: 0, retain: false }, options || {}));
    return true;
  } catch (error) {
    return false;
  }
}

function networkMqttResetQueue() {
  if (network.mqttQueueTimer) {
    window.clearTimeout(network.mqttQueueTimer);
    network.mqttQueueTimer = null;
  }
  network.mqttQueue = [];
  network.mqttQueueTopic = '';
  network.mqttQueueBytes = 0;
}

function networkMqttEncodeBatch(items) {
  const json = JSON.stringify({ t: '__batch', v: 1, items });
  if (window.pako && typeof window.pako.gzip === 'function' && json.length > 512) {
    try {
      const compressed = window.pako.gzip(json);
      if (compressed && compressed.length + 16 < json.length) return compressed;
    } catch (error) { /* fall back to plain JSON */ }
  }
  return json;
}

function networkMqttPublishBatch(client, topic, items) {
  if (!Array.isArray(items) || !items.length) return false;
  const maxBytes = networkMqttOptions().batchMaxBytes;
  let group = [];
  let size = 64;
  let sent = false;
  const flushGroup = () => {
    if (!group.length) return;
    sent = networkMqttPublish(client, topic, networkMqttEncodeBatch(group), { qos: 1 }) || sent;
    group = [];
    size = 64;
  };
  for (const item of items) {
    let itemSize = 0;
    try { itemSize = JSON.stringify(item).length + 1; } catch (error) { itemSize = 1024; }
    if (group.length && size + itemSize > maxBytes) flushGroup();
    group.push(item);
    size += itemSize;
    if (size >= maxBytes) flushGroup();
  }
  flushGroup();
  return sent;
}

function networkMqttFlushQueue(client) {
  if (network.mqttQueueTimer) {
    window.clearTimeout(network.mqttQueueTimer);
    network.mqttQueueTimer = null;
  }
  const items = network.mqttQueue;
  const topic = network.mqttQueueTopic;
  network.mqttQueue = [];
  network.mqttQueueTopic = '';
  network.mqttQueueBytes = 0;
  if (!items.length || !topic || !client || network.mqttClient !== client || !client.connected) {
    return false;
  }
  return networkMqttPublishBatch(client, topic, items);
}

function networkMqttQueueMessage(client, topic, message, exclude) {
  if (!client || !topic || !message || typeof message !== 'object') return false;
  if (network.mqttClient !== client || !client.connected) return false;
  const options = networkMqttOptions();
  if (network.mqttQueue.length && network.mqttQueueTopic && network.mqttQueueTopic !== topic) {
    networkMqttFlushQueue(client);
  }
  let item;
  let itemSize = 0;
  try {
    item = { m: message, x: String(exclude || '') };
    itemSize = JSON.stringify(item).length + 1;
  } catch (error) {
    return false;
  }
  network.mqttQueueTopic = topic;
  network.mqttQueue.push(item);
  network.mqttQueueBytes += itemSize;
  if (network.mqttQueueBytes >= options.batchMaxBytes) {
    networkMqttFlushQueue(client);
  } else if (!network.mqttQueueTimer) {
    network.mqttQueueTimer = window.setTimeout(() => {
      network.mqttQueueTimer = null;
      networkMqttFlushQueue(client);
    }, options.batchMs);
  }
  return true;
}

function networkMqttHostBroadcast(message, exceptConn) {
  if (network.kind !== 'mqtt' || network.role !== 'host' || !network.mqttTopics || !network.active) {
    return false;
  }
  let recipients = 0;
  for (const conn of network.connections.values()) {
    if (conn && conn.open && conn !== exceptConn) recipients += 1;
  }
  if (recipients <= 0) return false;
  return networkMqttQueueMessage(
    network.mqttClient,
    network.mqttTopics.down,
    message,
    exceptConn ? exceptConn.peer : ''
  );
}

function networkMqttAbort(client, graceful) {
  if (!client) return;
  networkMqttResetQueue();
  if (network.mqttClient === client) network.mqttClient = null;
  if (network.parentConn && network.parentConn._mqttClient === client) {
    network.parentConn.open = false;
    network.parentConn = null;
  }
  network.mqttTopics = null;
  network.mqttChannel = '';
  network.mqttLeavePending = false;
  try { client.end(!graceful); } catch (error) { /* ignore */ }
}

function networkMqttHostConnection(client, topics, channel) {
  const conn = {
    peer: channel,
    open: true,
    joined: false,
    send(message) {
      if (!conn.open || network.mqttClient !== client) return false;
      return networkMqttPublish(client, topics.guestBase + channel, message, { qos: 1 });
    },
    close() {
      if (!conn.open) return;
      conn.open = false;
      network.connections.delete(channel);
    },
  };
  return conn;
}

function networkMqttHandleHostGuest(client, topics, message) {
  if (!message || !network.active || network.kind !== 'mqtt' || network.role !== 'host') return;
  const channel = String(message.channel || '');
  if (!networkMqttValidChannel(channel)) return;
  let conn = network.connections.get(channel);
  if (!conn) {
    if (message.t !== 'join') return;
    conn = networkMqttHostConnection(client, topics, channel);
    network.connections.set(channel, conn);
  }
  if (message.t === 'join' && conn.joined) return;
  if (!conn.joined && message.t !== 'join') {
    if (message.t === 'leave') conn.close();
    return;
  }
  networkHandleHostData(conn, message);
  if (message.t === 'join') {
    if (networkPeerIdForConn(conn)) conn.joined = true;
    else conn.close();
  } else if (message.t === 'leave') {
    conn.close();
  }
}

function networkMqttHostControl(client, topics, channel, message, claim) {
  if (!message) return;
  if (message.t === 'host-claim' && message.channel !== channel &&
      networkMqttValidChannel(message.channel)) {
    // 已有房主，或同时创建同一房间的另一个候选人：告诉对方房间已被占用。
    networkMqttPublish(client, topics.ctl, {
      t: 'host-exists',
      to: message.channel,
      hostId: network.selfId,
    }, { qos: 1 });
  } else if (message.t === 'host-exists' && message.to === channel && !network.active) {
    claim.conflict = true;
  }
}

async function networkConnectMqttHost(room, name) {
  if (!networkMqttAvailable()) {
    throw networkMqttFailure('MQTT.js 未加载', 'mqtt-missing');
  }
  const options = networkMqttOptions();
  const topics = networkMqttTopics(room);
  const channel = networkMqttMakeChannel('h');
  networkMqttResetQueue();
  network.selfId = network.selfId || networkMakeId();
  network.kind = 'mqtt';
  network.role = 'host';
  network.manualClose = false;
  network.mqttTopics = topics;
  network.mqttChannel = channel;
  const claim = { conflict: false, closed: false };
  const will = {
    topic: topics.ctl,
    payload: JSON.stringify({ t: 'host-left', hostId: network.selfId, channel }),
    qos: 1,
    retain: false,
  };
  const client = await networkMqttConnectWithRetry(options, will);
  network.mqttClient = client;
  client.on('message', (topic, payload) => {
    if (network.mqttClient !== client) return;
    const message = networkMqttMessageFromPayload(payload);
    if (!message) return;
    if (topic === topics.ctl) {
      networkMqttHostControl(client, topics, channel, message, claim);
    } else if (topic === topics.up) {
      if (message.t === '__batch' && Array.isArray(message.items)) {
        for (const item of message.items) {
          if (item && item.m && typeof item.m === 'object') {
            networkMqttHandleHostGuest(client, topics, item.m);
          }
        }
      } else {
        networkMqttHandleHostGuest(client, topics, message);
      }
    }
  });
  client.on('close', () => {
    if (network.mqttClient !== client) return;
    if (!network.active) {
      claim.closed = true;
    } else if (!network.manualClose) {
      networkHandleDisconnect('MQTT 中继连接断开');
    }
  });
  client.on('error', () => { /* close 事件负责断开处理 */ });
  try {
    await networkMqttSubscribe(client, [topics.ctl, topics.up]);
    if (!networkMqttPublish(client, topics.ctl, {
      t: 'host-claim',
      hostId: network.selfId,
      channel,
      name,
    }, { qos: 1 })) {
      throw networkMqttFailure('无法发送房间创建请求', 'mqtt-send-failed');
    }
    await new Promise((resolve) => window.setTimeout(resolve, options.claimWaitMs));
  } catch (error) {
    networkMqttAbort(client, true);
    throw error && error.code ? error : networkMqttFailure('MQTT 中继连接失败', 'mqtt-connect-failed');
  }
  if (claim.closed || claim.conflict) {
    networkMqttAbort(client, true);
    throw networkMqttFailure(
      claim.conflict ? '房间已存在' : 'MQTT 连接关闭',
      claim.conflict ? 'mqtt-room-exists' : 'mqtt-closed'
    );
  }
  network.active = true;
  network.connecting = false;
  network.room = room;
  network.selfName = name;
  network.hostId = network.selfId;
  network.mqttClient = client;
  network.mqttTopics = topics;
  network.mqttChannel = channel;
  network.peers.clear();
  networkClearRemotes();
  network.connections.clear();
  networkSetStatus('已创建公共 MQTT 房间 ' + room + '，等待猫友加入');
  networkUpdateHud();
  return true;
}

async function networkConnectMqttClient(room, name) {
  if (!networkMqttAvailable()) {
    throw networkMqttFailure('MQTT.js 未加载', 'mqtt-missing');
  }
  const options = networkMqttOptions();
  const topics = networkMqttTopics(room);
  const channel = networkMqttMakeChannel('g');
  const guestTopic = topics.guestBase + channel;
  networkMqttResetQueue();
  network.selfId = network.selfId || networkMakeId();
  network.kind = 'mqtt';
  network.role = 'client';
  network.manualClose = false;
  network.mqttTopics = topics;
  network.mqttChannel = channel;
  const will = {
    topic: topics.up,
    payload: JSON.stringify({ t: 'leave', channel, id: network.selfId }),
    qos: 1,
    retain: false,
  };
  const client = await networkMqttConnectWithRetry(options, will);
  network.mqttClient = client;
  let settled = false;
  let joinTimer = null;
  let joinResolve = null;
  let joinReject = null;
  const joinPromise = new Promise((resolve, reject) => {
    joinResolve = resolve;
    joinReject = reject;
  });
  joinPromise.catch(() => { /* 失败由 await 路径统一处理，避免提前产生未处理拒绝 */ });
  const parentConn = {
    peer: '',
    open: true,
    _mqttClient: client,
    send(message) {
      if (!parentConn.open || network.mqttClient !== client) return false;
      const wrapped = Object.assign({}, message, { channel });
      if (wrapped.t === 'leave') {
        return networkMqttPublish(client, topics.up, wrapped, { qos: 1 });
      }
      return networkMqttQueueMessage(client, topics.up, wrapped, '');
    },
    close() {
      parentConn.open = false;
    },
  };
  network.parentConn = parentConn;
  const failJoin = (message, code) => {
    if (settled) return;
    settled = true;
    if (joinTimer) window.clearTimeout(joinTimer);
    if (joinReject) joinReject(networkMqttFailure(message, code));
  };
  client.on('message', (topic, payload) => {
    if (network.mqttClient !== client) return;
    const message = networkMqttMessageFromPayload(payload);
    if (!message) return;
    if (topic === topics.ctl) {
      if (message.t === 'host-left' && settled && network.active &&
          network.kind === 'mqtt' && network.role === 'client' &&
          message.hostId && network.hostId && message.hostId === network.hostId) {
        if (!network.manualClose) networkFinalDisconnect('房主已离开，房间结束');
      }
      return;
    }
    if (topic === topics.down) {
      if (message.t === '__batch' && Array.isArray(message.items)) {
        for (const item of message.items) {
          if (!item || !item.m || typeof item.m !== 'object') continue;
          if (item.x && item.x === channel) continue;
          if (settled) networkHandleMessage(item.m);
        }
      } else if (settled) {
        networkHandleMessage(message);
      }
      return;
    }
    if (topic !== guestTopic) return;
    if (message.t === 'welcome') {
      if (settled) return;
      settled = true;
      if (joinTimer) window.clearTimeout(joinTimer);
      networkApplyWelcome(message);
      parentConn.peer = network.hostId;
      if (joinResolve) joinResolve(message);
      return;
    }
    if (message.t === 'error' && !settled) {
      failJoin(message.message || message.code || '联机失败', message.code || 'mqtt-server-error');
      return;
    }
    if (settled) networkHandleMessage(message);
  });
  client.on('close', () => {
    if (network.mqttClient !== client) return;
    if (!settled) {
      failJoin('MQTT 连接关闭', 'mqtt-closed');
    } else if (network.active && !network.manualClose) {
      networkHandleDisconnect('MQTT 中继连接断开');
    }
  });
  client.on('error', () => { /* close 事件负责断开处理 */ });
  try {
    await networkMqttSubscribe(client, [topics.ctl, topics.down, guestTopic]);
    if (!settled) {
      if (!networkMqttPublish(client, topics.up, {
        t: 'join',
        id: network.selfId,
        name,
        channel,
      }, { qos: 1 })) {
        throw networkMqttFailure('无法发送加入请求', 'mqtt-send-failed');
      }
      joinTimer = window.setTimeout(() => failJoin('房主未响应', 'mqtt-join-timeout'), options.joinTimeoutMs);
    }
    await joinPromise;
  } catch (error) {
    networkMqttAbort(client, false);
    throw error && error.code ? error : networkMqttFailure('MQTT 握手失败', 'mqtt-handshake-failed');
  }
  return true;
}

function networkMqttSendLeave() {
  if (network.kind !== 'mqtt') return false;
  let sent = false;
  if (network.role === 'client' && network.parentConn && network.parentConn.open) {
    sent = network.parentConn.send({ t: 'leave' });
  } else if (network.role === 'host' && network.mqttClient && network.mqttTopics) {
    sent = networkMqttPublish(network.mqttClient, network.mqttTopics.ctl, {
      t: 'host-left',
      hostId: network.selfId,
      channel: network.mqttChannel,
    }, { qos: 1 });
  }
  network.mqttLeavePending = true;
  return sent;
}
