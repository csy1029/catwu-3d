// ============================================================
// Three.js 场景与模型工具
// ============================================================
let scene = null;
let camera = null;
let renderer = null;
let threeReady = false;
let hemiLight = null;
let sunLight = null;
let fillLight = null;
let shadowGeometry = null;
let cameraDesired = null;
let cameraLookCurrent = null;
let cameraLookTarget = null;
const WORLD_ROOTS = {};
const cameraOrbitInput = {
  pointers: new Map(),
  dragPointerId: null,
  lastX: 0,
  lastY: 0,
  pinchDistance: 0,
};
const materialCache = new Map();
const basicMaterialCache = new Map();
const geometryCache = new Map();

function getMaterial(color, options) {
  const opts = options || {};
  const key = 'L|' + color + '|' + JSON.stringify(opts);
  if (!materialCache.has(key)) {
    materialCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, opts)));
  }
  return materialCache.get(key);
}

function getBasicMaterial(color, options) {
  const opts = options || {};
  const key = 'B|' + color + '|' + JSON.stringify(opts);
  if (!basicMaterialCache.has(key)) {
    basicMaterialCache.set(key, new THREE.MeshBasicMaterial(Object.assign({ color }, opts)));
  }
  return basicMaterialCache.get(key);
}

function getBoxGeometry(w, h, d) {
  const key = w + '|' + h + '|' + d;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.BoxGeometry(w, h, d));
  return geometryCache.get(key);
}

function getCylinderGeometry(rTop, rBottom, h, segments) {
  const key = 'cyl|' + rTop + '|' + rBottom + '|' + h + '|' + segments;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.CylinderGeometry(rTop, rBottom, h, segments));
  return geometryCache.get(key);
}

function getConeGeometry(radius, height, segments) {
  const key = 'cone|' + radius + '|' + height + '|' + segments;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.ConeGeometry(radius, height, segments));
  return geometryCache.get(key);
}

function getIcosahedronGeometry(radius, detail) {
  const key = 'ico|' + radius + '|' + detail;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.IcosahedronGeometry(radius, detail));
  return geometryCache.get(key);
}

function getRingGeometry(inner, outer, segments) {
  const key = 'ring|' + inner + '|' + outer + '|' + segments;
  if (!geometryCache.has(key)) geometryCache.set(key, new THREE.RingGeometry(inner, outer, segments));
  return geometryCache.get(key);
}

function addBox(parent, w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(getBoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addMesh(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addBlobShadow(parent, radiusX, radiusZ, opacity) {
  const material = getBasicMaterial(0x33231d, {
    transparent: true,
    opacity: opacity == null ? 0.22 : opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(shadowGeometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.036;
  mesh.scale.set(radiusX, radiusZ, 1);
  mesh.renderOrder = 1;
  parent.add(mesh);
  return mesh;
}

function roundRectCanvas(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.arcTo(x + w, y, x + w, y + rr, rr);
  c.lineTo(x + w, y + h - rr);
  c.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  c.lineTo(x + rr, y + h);
  c.arcTo(x, y + h, x, y + h - rr, rr);
  c.lineTo(x, y + rr);
  c.arcTo(x, y, x + rr, y, rr);
  c.closePath();
}

function makeNameSprite(text, isPlayer, options) {
  const opts = options || {};
  const fontSize = Number.isFinite(opts.fontSize) ? opts.fontSize : 40;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.font = '900 ' + fontSize + 'px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const textWidth = c.measureText(text).width;
  const w = Math.min(300, textWidth + 58);
  const h = 58;
  const x = (canvas.width - w) / 2;
  const y = (canvas.height - h) / 2;
  roundRectCanvas(c, x, y, w, h, h / 2);
  c.fillStyle = isPlayer ? '#f08a3c' : 'rgba(42, 30, 25, .88)';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = isPlayer ? '#3a2a24' : 'rgba(255, 246, 229, .38)';
  c.stroke();
  c.fillStyle = isPlayer ? '#2f211c' : '#fff4e2';
  c.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.05, 0.615, 1);
  sprite.position.set(0, 2.14, 0);
  sprite.renderOrder = 20;
  return sprite;
}

function disposeNameSprite(sprite) {
  if (!sprite) return;
  if (sprite.parent) sprite.parent.remove(sprite);
  if (sprite.material) {
    if (sprite.material.map) sprite.material.map.dispose();
    sprite.material.dispose();
  }
}
