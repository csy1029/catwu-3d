// ============================================================
// 环境：一条 3D 低多边形街道
// ============================================================
function addGroundPlane(width, depth, color, x, y, z, parent) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), getMaterial(color));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  (parent || scene).add(mesh);
  return mesh;
}

function buildEnvironment(parent) {
  const root = parent || scene;
  const rng = mulberry32(20261217);
  const length = ENV.maxZ - ENV.minZ;
  const centerZ = (ENV.maxZ + ENV.minZ) / 2;

  // 地面、马路、人行道
  addGroundPlane(110, 360, 0x9f8c73, 0, -0.07, centerZ, root);
  addGroundPlane(12, length + 20, 0x585459, 0, 0, centerZ, root);
  addGroundPlane(9, length + 20, 0xdfc8a8, 10.5, 0.014, centerZ, root);
  addGroundPlane(9, length + 20, 0xdfc8a8, -10.5, 0.014, centerZ, root);

  const boxes = [];
  const windows = [];
  const cylinders = [];
  const bulbs = [];
  const foliage = [];
  const pushBox = (x, y, z, w, h, d, color, ry) => {
    boxes.push({ x, y, z, sx: w, sy: h, sz: d, color, ry: ry || 0 });
  };

  // 路缘、标线、斑马线、人行道分缝
  pushBox(6.14, 0.08, centerZ, 0.28, 0.16, length + 20, 0xbfa585);
  pushBox(-6.14, 0.08, centerZ, 0.28, 0.16, length + 20, 0xbfa585);
  pushBox(14.7, 0.07, centerZ, 0.3, 0.12, length + 20, 0xc9af8e);
  pushBox(-14.7, 0.07, centerZ, 0.3, 0.12, length + 20, 0xc9af8e);
  const lineY = 0.033;
  pushBox(-0.17, lineY, centerZ, 0.1, 0.025, length, 0xeac35c);
  pushBox(0.17, lineY, centerZ, 0.1, 0.025, length, 0xeac35c);
  pushBox(5.65, lineY, centerZ, 0.11, 0.025, length, 0xf1ece2);
  pushBox(-5.65, lineY, centerZ, 0.11, 0.025, length, 0xf1ece2);
  for (const cz of [4, 108]) {
    for (const x of [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5]) {
      pushBox(x, 0.036, cz, 0.95, 0.025, 2.2, 0xf2ede3);
    }
  }
  for (let z = -30; z < 240; z += 9) {
    pushBox(10.5, 0.03, z, 0.035, 0.012, 5.2, 0xcdb494);
    pushBox(-10.5, 0.03, z, 0.035, 0.012, 5.2, 0xcdb494);
  }

  // 两侧建筑、店招、遮阳棚、门、窗户
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const zc = -44 + i * 17;
      const height = 8.8 + rng() * 6.2;
      const wallColor = BUILDING_COLORS[Math.floor(rng() * BUILDING_COLORS.length)];
      const accentColor = AWNING_COLORS[Math.floor(rng() * AWNING_COLORS.length)];
      const isHouseBuilding = HOUSES.some((house) => house.areaId === 'city' && house.side === sign && house.buildingZ === zc);
      const cx = sign * (ENV.buildingFront + ENV.buildingDepth / 2);
      pushBox(cx, height / 2, zc, ENV.buildingDepth, height, ENV.buildingWidthZ, wallColor);
      pushBox(cx, height + 0.17, zc, ENV.buildingDepth + 0.35, 0.35, ENV.buildingWidthZ + 0.35, 0x8f6e5b);
      if (!isHouseBuilding) pushBox(sign * (ENV.buildingFront - 0.08), 4.1, zc, 0.16, 0.95, 10.4, accentColor);
      if (!isHouseBuilding) pushBox(sign * (ENV.buildingFront - 0.78), 3.35, zc, 1.5, 0.22, 12.0, accentColor);
      pushBox(sign * (ENV.buildingFront - 0.03), 3.68, zc, 0.12, 0.26, ENV.buildingWidthZ, 0xf2e4d0);
      const doorZ = zc + (rng() - 0.5) * 5;
      pushBox(sign * (ENV.buildingFront - 0.06), 1.1, doorZ, 0.1, 2.15, 1.5, 0x5c493d);
      for (const house of HOUSES) {
        if (house.areaId === 'city' && house.side === sign && house.buildingZ === zc) house.doorZ = doorZ;
      }
      const floors = Math.max(1, Math.min(4, Math.floor((height - 4.8) / 2.15)));
      for (let floor = 0; floor < floors; floor++) {
        const wy = 5.85 + floor * 2.15;
        for (const dz of [-3.25, 3.25]) {
          windows.push({ x: sign * (ENV.buildingFront - 0.05), y: wy, z: zc + dz, sx: 0.08, sy: 1.3, sz: 1.5, color: 0xffe2a4 });
        }
      }
    }
  }

  // 路灯：灯杆用圆柱实例，灯头像/横臂用方块实例，灯泡用发光几何体实例
  for (const sign of [-1, 1]) {
    for (let z = -26; z < 242; z += 48) {
      const px = sign * 13.8;
      cylinders.push({ x: px, y: 2.5, z, sx: 0.09, sy: 5.0, sz: 0.09, color: 0x4d4038 });
      pushBox(px - sign * 0.42, 5.02, z, 0.9, 0.1, 0.1, 0x4d4038);
      pushBox(px - sign * 0.82, 4.88, z, 0.5, 0.22, 0.5, 0x514036);
      bulbs.push({ x: px - sign * 0.82, y: 4.68, z, sx: 0.15, sy: 0.15, sz: 0.15, color: 0xffe5a3 });
    }
  }

  // 行道树
  const leafColors = [0x6e9c77, 0x84b08a, 0x5f8d6f, 0x6f8f63];
  for (const sign of [-1, 1]) {
    for (let z = -18; z < 238; z += 76) {
      const tx = sign * 12.9 + (rng() - 0.5) * 0.6;
      cylinders.push({ x: tx, y: 0.85, z, sx: 0.17, sy: 1.7, sz: 0.17, color: 0x76513a });
      foliage.push({ x: tx, y: 2.15, z, sx: 1.0, sy: 1.0, sz: 1.0, color: leafColors[Math.floor(rng() * leafColors.length)] });
      foliage.push({ x: tx + 0.25, y: 2.85, z: z - 0.15, sx: 0.72, sy: 0.72, sz: 0.72, color: leafColors[Math.floor(rng() * leafColors.length)] });
    }
  }

  // 街边垃圾桶等小物
  const binColors = [0x4e7f89, 0xb56050, 0x6f8b5b];
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 10 + i * 34;
    pushBox(side * 13.2, 0.43, z, 0.58, 0.85, 0.58, binColors[i % binColors.length]);
    pushBox(side * 13.2, 0.9, z, 0.66, 0.1, 0.66, 0x4a3b33);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const addInstances = (items, geometry, material) => {
    if (items.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(item.rx || 0, item.ry || 0, item.rz || 0);
      dummy.scale.set(item.sx == null ? 1 : item.sx, item.sy == null ? 1 : item.sy, item.sz == null ? 1 : item.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (item.color != null) mesh.setColorAt(i, color.setHex(item.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    root.add(mesh);
    return mesh;
  };

  addInstances(boxes, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  addInstances(windows, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0xffc46b, emissiveIntensity: 0.28 }));
  addInstances(cylinders, new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
  addInstances(bulbs, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const foliageMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  addInstances(foliage, new THREE.IcosahedronGeometry(1, 0), foliageMat);
  root.userData.seasonFoliageMat = foliageMat;
}
