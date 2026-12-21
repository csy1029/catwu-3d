// ============================================================
// 大世界地形区块（Phase 1）
// 当前 3 个街段保留为城市；其余地形是独立模板区块，
// 通过道路入口切换，不做无缝大世界。
// ============================================================
function addTerrainInstances(root, items, geometry, material) {
  if (!root || !items || items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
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
}

function buildAreaBoundaries(area, root, terrain, boxes) {
  const centerZ = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
  const length = BOUNDS.maxZ - BOUNDS.minZ;
  const push = (x, y, z, sx, sy, sz, color) => {
    boxes.push({ x, y, z, sx, sy, sz, color });
  };
  // 非城市两侧用围栏，城市两侧已有建筑/人行道边界。
  if (area.id !== 'city') {
    const areaHouses = HOUSES.filter((house) => house.areaId === area.id);
    const gapHalf = Math.max(2.4, (Number(CONFIG.houseApproachHalfDepth) || 2.8) + 0.5);
    for (const side of [-1, 1]) {
      const x = side * 12.62;
      const gaps = areaHouses
        .filter((house) => house.side === side && Number.isFinite(house.doorZ))
        .map((house) => ({ min: house.doorZ - gapHalf, max: house.doorZ + gapHalf }))
        .sort((a, b) => a.min - b.min);
      const segments = [];
      let cursor = BOUNDS.minZ - 4;
      for (const gap of gaps) {
        if (gap.min > cursor + 0.1) segments.push([cursor, gap.min]);
        cursor = Math.max(cursor, gap.max);
      }
      if (cursor < BOUNDS.maxZ + 4) segments.push([cursor, BOUNDS.maxZ + 4]);
      for (const segment of segments) {
        const start = Math.max(BOUNDS.minZ - 4, segment[0]);
        const end = Math.min(BOUNDS.maxZ + 4, segment[1]);
        if (end - start < 0.2) continue;
        push(x, 0.5, (start + end) / 2, 0.16, 0.9, end - start, terrain.fence);
        push(x, 1.05, (start + end) / 2, 0.2, 0.18, end - start, terrain.fence);
      }
      for (let z = BOUNDS.minZ; z <= BOUNDS.maxZ; z += 7) {
        if (gaps.some((gap) => z > gap.min - 0.2 && z < gap.max + 0.2)) continue;
        push(x, 0.8, z, 0.3, 1.6, 0.3, terrain.fence);
      }
      for (const gap of gaps) {
        push(x, 0.8, gap.min, 0.34, 1.6, 0.34, terrain.fence);
        push(x, 0.8, gap.max, 0.34, 1.6, 0.34, terrain.fence);
      }
    }
  }
  for (const end of ['min', 'max']) {
    const z = end === 'min' ? BOUNDS.minZ : BOUNDS.maxZ;
    const neighborId = end === 'min' ? area.prev : area.next;
    const destination = neighborId ? getAreaById(neighborId) : null;
    if (destination) {
      // 道路门：中间留出约 13 宽的车道，两侧是围栏柱。
      for (const side of [-1, 1]) {
        push(side * 9.45, 0.62, z, 5.9, 0.3, 0.35, terrain.fence);
        push(side * 9.45, 0.28, z, 5.9, 0.18, 0.25, terrain.fence);
        push(side * 6.45, 1.4, z, 0.34, 2.8, 0.34, terrain.fence);
      }
      push(0, 2.88, z, 13.2, 0.22, 0.32, terrain.fence);
    } else {
      // 地图尽头：完整路障，玩家无法越过 Z 边界。
      push(0, 0.55, z, 24.4, 0.22, 0.36, terrain.fence);
      push(0, 1.05, z, 24.4, 0.22, 0.36, terrain.fence);
      for (let x = -12; x <= 12; x += 3) {
        push(x, 0.72, z, 0.28, 1.5, 0.28, terrain.fence);
      }
    }
    const sign = makeNameSprite(destination ? destination.name : '道路尽头', false, { fontSize: 28 });
    sign.material.depthTest = true;
    sign.scale.set(1.25, 0.375, 1);
    sign.position.set(0, 3.7, z + (end === 'min' ? 0.35 : -0.35));
    sign.renderOrder = 18;
    root.add(sign);
  }
}

function buildTerrainArea(area, root) {
  const terrain = getTerrainDefForArea(area);
  const centerZ = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
  const length = BOUNDS.maxZ - BOUNDS.minZ + 70;
  const rng = mulberry32(17300 + WORLD_AREAS.findIndex((item) => item.id === area.id) * 97);
  const boxes = [];
  const cylinders = [];
  const foliage = [];
  const pushBox = (x, y, z, w, h, d, color, ry) => {
    boxes.push({ x, y, z, sx: w, sy: h, sz: d, color, ry: ry || 0 });
  };
  const pushCylinder = (x, y, z, radius, height, color) => {
    cylinders.push({ x, y, z, sx: radius, sy: height, sz: radius, color });
  };
  const pushFoliage = (x, y, z, scale, color) => {
    foliage.push({ x, y, z, sx: scale, sy: scale, sz: scale, color });
  };
  const areaHouses = HOUSES.filter((house) => house.areaId === area.id);
  const nearAreaHouse = (x, z, radius) => {
    const side = Math.sign(x) || 1;
    return areaHouses.some((house) => house.side === side && Math.abs(z - house.buildingZ) < (radius || 8));
  };
  const sideX = () => (rng() < 0.5 ? -1 : 1) * (14.8 + rng() * 3.2);
  const addTree = (x, z, scale, color) => {
    if (nearAreaHouse(x, z, 8)) return;
    pushCylinder(x, 0.8, z, 0.18, 1.6, 0x76513a);
    pushFoliage(x, 2.2, z, scale || 1.1, color);
    pushFoliage(x + 0.2, 2.9, z - 0.1, (scale || 1.1) * 0.72, color);
  };
  const addBlockBuilding = (x, z, w, h, d, wallColor, roofColor) => {
    pushBox(x, h / 2, z, w, h, d, wallColor);
    pushBox(x, h + 0.16, z, w + 0.35, 0.32, d + 0.35, roofColor);
  };

  addGroundPlane(110, 360, terrain.ground, 0, -0.075, centerZ, root);
  addGroundPlane(12, length, terrain.road, 0, 0, centerZ, root);
  addGroundPlane(9, length, terrain.shoulder, 10.5, 0.014, centerZ, root);
  addGroundPlane(9, length, terrain.shoulder, -10.5, 0.014, centerZ, root);

  // 道路中线/边线，保持和城市道路一致的 2D 视觉语言。
  pushBox(-0.17, 0.031, centerZ, 0.1, 0.024, length - 6, 0xeac35c);
  pushBox(0.17, 0.031, centerZ, 0.1, 0.024, length - 6, 0xeac35c);
  pushBox(5.65, 0.031, centerZ, 0.11, 0.024, length - 6, 0xf1ece2);
  pushBox(-5.65, 0.031, centerZ, 0.11, 0.024, length - 6, 0xf1ece2);

  // 可进入猫屋的地形外立面：正面与城市房屋保持同一 ENV.buildingFront，
  // 门口交给 buildHouseEntrances() 统一加门框/门板/房名。
  for (const house of areaHouses) {
    const side = house.side;
    const z = house.buildingZ;
    const cx = side * (ENV.buildingFront + ENV.buildingDepth / 2);
    addBlockBuilding(cx, z, ENV.buildingDepth, 5.6, 10.4, house.colors.wall, house.colors.trim);
    pushBox(side * (ENV.buildingFront - 0.05), 4.15, z - 3.0, 0.08, 1.2, 1.5, 0xffe2a4);
    pushBox(side * (ENV.buildingFront - 0.05), 4.15, z + 3.0, 0.08, 1.2, 1.5, 0xffe2a4);
    pushBox(side * (ENV.buildingFront - 0.03), 3.68, z, 0.12, 0.26, 10.4, 0xf2e4d0);
  }

  if (area.terrainId === 'rural') {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 18 + i * 44;
      addBlockBuilding(side * 17, z, 7.2, 4.8, 10, terrain.building, 0x6b4f3b);
      addBlockBuilding(side * 17, z + 9, 4.2, 6.2, 5.5, 0x8d7758, 0x6b4f3b);
      for (let j = 0; j < 3; j++) pushBox(side * (28 + j * 3), 0.02, z - 9, 4, 0.03, 11, 0x9ca85e);
      for (let j = 0; j < 2; j++) pushCylinder(side * (14.8 + j * 2.4), 0.62, z + 14, 0.85, 1.25, 0xc7a35f);
    }
    for (let i = 0; i < 5; i++) addTree(sideX(), 10 + i * 40, 1.2, terrain.leaf);
  } else if (area.terrainId === 'plains') {
    for (let i = 0; i < 6; i++) {
      const x = sideX();
      const z = 15 + i * 36;
      if (nearAreaHouse(x, z, 8)) continue;
      pushFoliage(x, 0.25, z, 0.45 + rng() * 0.25, 0x77745f);
      pushFoliage(x + 0.8, 0.18, z + 1.2, 0.28 + rng() * 0.15, 0x8b8167);
    }
    for (let i = 0; i < 4; i++) addTree(sideX(), 22 + i * 55, 0.95, terrain.leaf);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pushBox(side * 27, 0.02, 40 + i * 40, 14, 0.03, 22, 0x9aaa67);
    }
  } else if (area.terrainId === 'industrial') {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 20 + i * 45;
      addBlockBuilding(side * 18, z, 8.2, 6.5 + rng() * 2, 14, terrain.building, 0x54585f);
      for (let j = 0; j < 2; j++) {
        pushCylinder(side * (14.7 + j * 2.8), 2.1, z + 13, 1.45, 4.2, 0x7f8a8f);
        pushCylinder(side * (14.7 + j * 2.8), 4.35, z + 13, 1.55, 0.28, 0x555b60);
      }
    }
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pushBox(side * 14.7, 0.58, 30 + i * 42, 3.4, 1.15, 2.4, i % 2 ? 0xb35a38 : 0x3d6a80);
    }
  } else if (area.terrainId === 'park') {
    for (let i = 0; i < 9; i++) addTree(sideX(), 8 + i * 23, 0.9 + rng() * 0.45, terrain.leaf);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 40 + i * 38;
      pushBox(side * 15.1, 0.45, z, 2.8, 0.18, 0.75, 0x9b6e45);
      pushBox(side * 15.1, 0.72, z - 0.32, 2.8, 0.5, 0.18, 0x9b6e45);
    }
    addGroundPlane(17, 20, 0x6d9ca7, 23, 0.021, 108, root);
  } else if (area.terrainId === 'town') {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 20 + i * 43;
      addBlockBuilding(side * 16.5, z, 6, 5.2, 9, terrain.building, 0x6e4f3f);
      addBlockBuilding(side * 16.5, z + 10, 4.8, 4.2, 6, 0x9c7d5e, 0x60493f);
    }
    for (let i = 0; i < 5; i++) addTree(sideX(), 15 + i * 40, 1.05, terrain.leaf);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pushBox(side * 13.9, 1.3, 25 + i * 44, 0.14, 2.6, 0.14, 0x4d4038);
      pushBox(side * 13.2, 2.55, 25 + i * 44, 1.4, 0.16, 0.16, 0x4d4038);
      pushFoliage(side * 12.6, 2.36, 25 + i * 44, 0.16, 0xffe5a3);
    }
  } else {
    // city 主体使用现有 buildEnvironment；这里只补边界。
    for (let i = 0; i < 6; i++) addTree(sideX(), 18 + i * 33, 1.1, terrain.leaf);
  }
  buildAreaBoundaries(area, root, terrain, boxes);

  const boxMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const cylinderMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const foliageMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  root.userData.seasonFoliageMat = foliageMat;
  addTerrainInstances(root, boxes, new THREE.BoxGeometry(1, 1, 1), boxMat);
  addTerrainInstances(root, cylinders, new THREE.CylinderGeometry(1, 1, 1, 6), cylinderMat);
  addTerrainInstances(root, foliage, new THREE.IcosahedronGeometry(1, 0), foliageMat);
}

function buildWorld() {
  for (const area of WORLD_AREAS) {
    const root = new THREE.Group();
    root.name = area.rootName;
    root.visible = area.id === 'city';
    scene.add(root);
    WORLD_ROOTS[area.id] = root;
  }
  buildEnvironment(WORLD_ROOTS.city);
  finalizeHouseLayout();
  buildRegionSigns(WORLD_ROOTS.city);
  for (const area of WORLD_AREAS) {
    if (area.id === 'city') continue;
    buildTerrainArea(area, WORLD_ROOTS[area.id]);
  }
  for (const area of WORLD_AREAS) {
    buildHouseEntrances(WORLD_ROOTS[area.id], area.id);
  }
  buildRoofLadders();
  buildSqueezeGapMarkers();
  buildPrankObjects();
  // 城市只补世界尽头/出口的门与路障，不铺新地形。
  const cityBoxes = [];
  buildAreaBoundaries(WORLD_AREA_BY_ID.city, WORLD_ROOTS.city, TERRAIN_DEFS.city, cityBoxes);
  addTerrainInstances(
    WORLD_ROOTS.city,
    cityBoxes,
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true })
  );
  buildInteriors();
  for (const area of WORLD_AREAS) addSeasonSnowCover(WORLD_ROOTS[area.id]);
  updateWorldAreaVisibility();
}

function buildSqueezeGapMarkers() {
  for (const gap of SQUEEZE_GAPS) {
    const root = WORLD_ROOTS[gap.areaId];
    if (!root) continue;
    const marker = new THREE.Group();
    const x = gap.side * 12.72;
    addBox(marker, 0.46, 0.68, 1.05, getBasicMaterial(0x211b18), x, 0.34, gap.z);
    const pipe = new THREE.Mesh(
      getCylinderGeometry(0.18, 0.18, 1.0, 8),
      getMaterial(0x5c6d78)
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(gap.side * 12.35, 0.3, gap.z + 0.65);
    marker.add(pipe);
    const label = makeNameSprite(gap.label, false, { fontSize: 22 });
    label.scale.set(0.82, 0.245, 1);
    label.position.set(gap.side * 12.72, 1.0, gap.z);
    marker.add(label);
    root.add(marker);
  }
}

function buildPrankObjects() {
  for (const def of PRANK_DEFS) {
    const root = WORLD_ROOTS[def.areaId];
    if (!root) continue;
    const group = new THREE.Group();
    const x = def.side * 10.75;
    if (def.type === 'trash') {
      const can = new THREE.Group();
      addBox(can, 0.62, 0.82, 0.62, getMaterial(0x65736a), 0, 0.41, 0);
      addBox(can, 0.7, 0.1, 0.7, getMaterial(0x4b5650), 0, 0.86, 0);
      addBox(can, 0.2, 0.12, 0.08, getMaterial(0x2f3733), 0, 0.94, 0.28);
      group.add(can);
      group.userData.tiltPivot = can;
    } else if (def.type === 'box') {
      const box = new THREE.Group();
      addBox(box, 0.7, 0.56, 0.62, getMaterial(0xc49a63), 0, 0.28, 0);
      addBox(box, 0.14, 0.06, 0.62, getMaterial(0xe7c897), 0, 0.58, 0);
      group.add(box);
      group.userData.tiltPivot = box;
    } else if (def.type === 'coop') {
      const coop = new THREE.Group();
      addBox(coop, 1.1, 0.72, 0.9, getMaterial(0xa7794b), 0, 0.36, 0);
      addBox(coop, 1.16, 0.13, 0.56, getMaterial(0x8f5f3a), 0, 0.78, 0.1);
      addBox(coop, 0.26, 0.14, 0.1, getMaterial(0x3e2d22), 0, 0.34, 0.48);
      addBox(coop, 0.16, 0.18, 0.24, getMaterial(0xf1e3c3), 0.28, 1.0, 0.05);
      group.add(coop);
      group.userData.tiltPivot = coop;
    } else if (def.type === 'scarecrow') {
      const scare = new THREE.Group();
      addBox(scare, 0.12, 1.45, 0.12, getMaterial(0x6d4a2e), 0, 0.72, 0);
      addBox(scare, 1.15, 0.13, 0.13, getMaterial(0x6d4a2e), 0, 1.12, 0);
      addBox(scare, 0.34, 0.34, 0.28, getMaterial(0xd4aa6a), 0, 1.48, 0);
      addBox(scare, 0.5, 0.07, 0.44, getMaterial(0x745335), 0, 1.7, 0);
      group.add(scare);
      group.userData.tiltPivot = scare;
    } else {
      const bench = new THREE.Group();
      addBox(bench, 1.35, 0.18, 0.5, getMaterial(0x8d6846), 0, 0.52, 0);
      addBox(bench, 1.35, 0.14, 0.16, getMaterial(0x7c5a3d), 0, 0.94, -0.22);
      addBox(bench, 0.12, 0.5, 0.12, getMaterial(0x4e3e33), 0.48, 0.25, 0.14);
      addBox(bench, 0.12, 0.5, 0.12, getMaterial(0x4e3e33), -0.48, 0.25, 0.14);
      group.add(bench);
      group.userData.tiltPivot = bench;
    }
    const label = makeNameSprite(def.label, false, { fontSize: 20 });
    label.scale.set(0.9, 0.27, 1);
    label.position.set(0, 1.65, 0);
    group.add(label);
    group.position.set(x, 0, def.z);
    root.add(group);
    def.x = x;
    def.root = group;
  }
}

function buildRoofLadders() {
  for (const roof of ROOF_DEFS) {
    const parent = WORLD_ROOTS[roof.areaId];
    if (!parent || roof.ladderRoot) continue;
    const group = new THREE.Group();
    const wood = getMaterial(0x8b6846);
    const metal = getMaterial(0x8f9ba0);
    const ladderX = roof.side * (ENV.buildingFront - 0.35);
    const height = roof.height;
    addBox(group, 0.08, height + 0.2, 0.1, wood, ladderX, (height + 0.2) / 2, roof.ladderZ - 0.24);
    addBox(group, 0.08, height + 0.2, 0.1, wood, ladderX, (height + 0.2) / 2, roof.ladderZ + 0.24);
    for (let i = 0; i < 9; i++) {
      addBox(group, 0.07, 0.07, 0.48, metal, ladderX, 0.55 + i * 0.62, roof.ladderZ);
    }
    const label = makeNameSprite('爬梯', false, { fontSize: 22 });
    label.scale.set(1.05, 0.31, 1);
    label.position.set(roof.side * 14.8, height + 0.85, roof.ladderZ);
    group.add(label);
    parent.add(group);
    roof.ladderRoot = group;

    const cacheDef = HIDDEN_ITEM_DEFS.find((item) => item.type === roof.cacheType) || HIDDEN_ITEM_DEFS[0];
    const cacheModel = createHiddenItemModel(cacheDef);
    cacheModel.root.position.set(roof.cacheX, height, roof.cacheZ);
    parent.add(cacheModel.root);
    roof.cacheName = cacheDef.name;
    roof.cacheRoot = cacheModel.root;
    roof.cacheLabelSprite = cacheModel.labelSprite;
  }
}

function addSeasonSnowCover(root) {
  if (!root || root.userData.seasonSnow) return null;
  const centerZ = (BOUNDS.minZ + BOUNDS.maxZ) / 2;
  const material = new THREE.MeshLambertMaterial({
    color: 0xf2f7ff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 360), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, -0.06, centerZ);
  mesh.renderOrder = 1;
  mesh.visible = false;
  root.add(mesh);
  root.userData.seasonSnow = mesh;
  return mesh;
}

function updateWorldAreaVisibility() {
  const streetVisible = game.location === 'street';
  for (const area of WORLD_AREAS) {
    const root = WORLD_ROOTS[area.id];
    if (root) root.visible = streetVisible && area.id === (game.areaId || 'city');
  }
}
