/*
 * 橘猫老吴 · 公网联机配置
 *
 * 这是唯一需要改动的联机入口配置：
 *   mode: "wss"    -> 优先 WSS，服务不可用时回退 PeerJS/WebRTC
 *   mode: "mqtt"   -> 使用公共 MQTT over WebSocket 中继（静态站推荐）
 *   mode: "webrtc" -> 只使用 PeerJS/WebRTC（不经过 MQTT）
 *   mode: "offline"-> 关闭联机入口，只玩单机
 *   wsUrl: "wss://你的公网域名/ws"（部署 Node WebSocket 服务后填写）
 *
 * 生产构建时，tools/build.js 会把环境变量 PUBLIC_WS_URL 写入
 * window.__LAOWU_WS_URL；该值优先于这里的 wsUrl。PUBLIC_WS_URL 留空时，
 * transport.js 使用当前页面同源的 wss://<当前域名>/ws（Render 单服务部署即这种模式）。
 *
 * 纯静态站点没有 /ws 服务时，可以：
 *   mode: "wss", wsUrl: ""  -> 自动探测同源 /health，失败后回退 PeerJS
 * 或明确配置：
 *   mode: "mqtt"
 *
 * MQTT 模式使用公共 broker 转发房间消息，不需要账号或后端服务器。
 * 传输顺序：MQTT 公共中继 -> PeerJS 公共云 -> 单机。房主浏览器负责房间
 * 准入与共享世界（NPC/卡车/狗/路人/食物/巧克力）的权威模拟。
 * GitHub Pages 页面会自动使用 mqtt 模式；加 ?net=peer 可强制改用 PeerJS，
 * 加 ?net=mqtt 可在任意页面强制尝试 MQTT（便于本地与静态预览）。
 *
 * 不要把 localhost / 127.0.0.1 / 局域网 IP 填进正式配置。
 * TURN/STUN 选项在 peerOptions.config 中配置；长期凭据不要写进前端。
 */
(function () {
  var defaults = {
    mode: 'wss',
    wsUrl: '',
    wsPath: '/ws',
    peerOptions: {
      host: '0.peerjs.com',
      port: 443,
      path: '/',
      secure: true,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' }
          // 如需 TURN，生产环境通过后端/环境变量发放短期凭据，不要写死长期账号。
        ]
      }
    },
    mqtt: {
      brokerUrl: 'wss://broker.emqx.io:8084/mqtt',
      topicPrefix: 'catwu3d/v1',
      keepalive: 30,
      connectTimeoutMs: 8000,
      connectAttempts: 2,
      claimWaitMs: 900,
      joinTimeoutMs: 5000,
      batchMs: 200,
      batchMaxBytes: 20000,
      broadcastHz: 4
    }
  };
  var external = window.__LAOWU_NETWORK_CONFIG__ || {};
  // GitHub Pages 只能托管静态文件；自动启用公共 MQTT 中继，失败时仍会回退
  // PeerJS/WebRTC 和单机。显式传入 mode 时仍以显式配置为准。
  if (/\.github\.io$/i.test(location.hostname) && !external.mode) {
    external = Object.assign({}, external, { mode: 'mqtt', wsUrl: '' });
  }
  var peerOptions = Object.assign({}, defaults.peerOptions, external.peerOptions || {});
  if (external.peerOptions && external.peerOptions.config) {
    peerOptions.config = external.peerOptions.config;
  } else {
    peerOptions.config = defaults.peerOptions.config;
  }
  var mqttOptions = Object.assign({}, defaults.mqtt, external.mqtt || {});
  window.__LAOWU_NETWORK_CONFIG__ = Object.assign({}, defaults, external, {
    peerOptions: peerOptions,
    mqtt: mqttOptions
  });
})();
