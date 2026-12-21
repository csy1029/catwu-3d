/*
 * 橘猫老吴 · 公网联机配置
 *
 * 这是唯一需要改动的联机入口配置：
 *   mode: "wss"    -> 优先 WSS，服务不可用时回退 PeerJS/WebRTC
 *   mode: "webrtc" -> 只使用 PeerJS/WebRTC（纯静态托管时可这样配置）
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
 *   mode: "webrtc"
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
    }
  };
  var external = window.__LAOWU_NETWORK_CONFIG__ || {};
  // GitHub Pages 只能托管静态文件；自动切换到项目自带的 PeerJS/WebRTC 兜底，
  // 避免页面反复尝试连接同源 /ws 后才失败。显式传入 mode 时仍以显式配置为准。
  if (/\.github\.io$/i.test(location.hostname) && !external.mode) {
    external = Object.assign({}, external, { mode: 'webrtc', wsUrl: '' });
  }
  var peerOptions = Object.assign({}, defaults.peerOptions, external.peerOptions || {});
  if (external.peerOptions && external.peerOptions.config) {
    peerOptions.config = external.peerOptions.config;
  } else {
    peerOptions.config = defaults.peerOptions.config;
  }
  window.__LAOWU_NETWORK_CONFIG__ = Object.assign({}, defaults, external, { peerOptions: peerOptions });
})();
