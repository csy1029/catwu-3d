function createCatModel(palette, opts) {
  const options = opts || {};
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const baseScale = options.isPlayer ? 1.06 : (options.scale || 0.95);
  rig.scale.setScalar(baseScale);
  addBlobShadow(root, 0.66 * baseScale, 0.78 * baseScale, 0.24);

  const fur = getMaterial(palette.body);
  const dark = getMaterial(palette.dark);
  const belly = getMaterial(palette.belly);
  const earInner = getMaterial(palette.ear);
  const eyeMat = getMaterial(palette.eye);
  const noseMat = getMaterial(palette.nose);
  const collarMat = getMaterial(palette.collar);
  const pupilMat = getBasicMaterial(0x2b211c);
  const whiteMat = getBasicMaterial(0xfffaf0);
  const goldMat = getMaterial(0xffd45c);

  // 身体与花纹
  addBox(rig, 0.64, 0.58, 0.98, fur, 0, 0.64, 0);
  addBox(rig, 0.38, 0.35, 0.045, belly, 0, 0.56, 0.505);
  if (palette.pattern === 'calico') {
    addBox(rig, 0.5, 0.045, 0.34, getMaterial(palette.patchA), -0.02, 0.94, -0.23);
    addBox(rig, 0.42, 0.045, 0.3, getMaterial(palette.patchB), 0.05, 0.945, 0.16);
  } else {
    for (const z of [-0.28, -0.05, 0.19]) addBox(rig, 0.66, 0.045, 0.11, dark, 0, 0.94, z);
  }

  // 头、额头花纹、耳朵
  const head = new THREE.Group();
  head.position.set(0, 1.04, 0.36);
  rig.add(head);
  addBox(head, 0.62, 0.56, 0.56, fur, 0, 0, 0);
  if (palette.pattern === 'calico') {
    addBox(head, 0.34, 0.045, 0.36, getMaterial(palette.patchA), -0.13, 0.292, 0);
    addBox(head, 0.26, 0.04, 0.28, getMaterial(palette.patchB), 0.17, 0.296, 0.02);
  } else {
    for (const x of [-0.16, 0, 0.16]) addBox(head, 0.09, 0.045, 0.32, dark, x, 0.29, 0.02);
  }
  for (const side of [-1, 1]) {
    const earMat = palette.pattern === 'calico' ? getMaterial(side < 0 ? palette.patchA : palette.patchB) : fur;
    const ear = new THREE.Mesh(getConeGeometry(0.17, 0.32, 4), earMat);
    ear.position.set(side * 0.2, 0.43, -0.02);
    ear.rotation.y = Math.PI / 4;
    head.add(ear);
    const inner = new THREE.Mesh(getConeGeometry(0.085, 0.2, 4), earInner);
    inner.position.set(side * 0.2, 0.43, 0.095);
    inner.rotation.y = Math.PI / 4;
    head.add(inner);
  }

  // 眼睛、腮帮、口鼻、胡须
  for (const side of [-1, 1]) {
    addBox(head, 0.125, 0.14, 0.035, eyeMat, side * 0.16, 0.06, 0.292);
    addBox(head, 0.05, 0.11, 0.04, pupilMat, side * 0.16, 0.055, 0.313);
    addBox(head, 0.035, 0.045, 0.045, whiteMat, side * 0.16 - 0.025, 0.105, 0.315);
    addBox(head, 0.11, 0.028, 0.025, dark, side * 0.16, 0.165, 0.295);
    addBox(head, 0.1, 0.11, 0.08, belly, side * 0.27, -0.1, 0.255);
  }
  addBox(head, 0.27, 0.19, 0.07, belly, 0, -0.11, 0.292);
  addBox(head, 0.085, 0.065, 0.05, noseMat, 0, -0.055, 0.33);
  addBox(head, 0.02, 0.06, 0.02, pupilMat, 0, -0.12, 0.33);
  addBox(head, 0.08, 0.025, 0.025, noseMat, 0, -0.165, 0.328);
  for (const side of [-1, 1]) {
    const whisker = getBasicMaterial(0xfff8ec);
    const w1 = addBox(head, 0.28, 0.02, 0.02, whisker, side * 0.42, -0.06, 0.22);
    w1.rotation.z = side * 0.12;
    const w2 = addBox(head, 0.28, 0.02, 0.02, whisker, side * 0.42, -0.14, 0.22);
    w2.rotation.z = side * -0.08;
  }

  // 项圈与圆铃铛
  addBox(rig, 0.68, 0.1, 0.58, collarMat, 0, 0.8, 0.32);
  addMesh(rig, getIcosahedronGeometry(0.072, 1), goldMat, 0, 0.725, 0.635);
  addBox(rig, 0.125, 0.022, 0.05, dark, 0, 0.715, 0.665);

  // 四条腿与小脚趾
  const legPivots = [];
  for (const [lx, lz] of [[-0.22, 0.28], [0.22, 0.28], [-0.22, -0.28], [0.22, -0.28]]) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.42, lz);
    rig.add(pivot);
    addBox(pivot, 0.15, 0.38, 0.17, fur, 0, -0.19, 0);
    addBox(pivot, 0.17, 0.1, 0.21, belly, 0, -0.37, 0.02);
    for (const tx of [-0.048, 0, 0.048]) addBox(pivot, 0.04, 0.05, 0.05, belly, tx, -0.385, 0.13);
    legPivots.push(pivot);
  }

  // 尾巴（四段渐变）
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0.24, 0.68, -0.46);
  rig.add(tailGroup);
  const tail1 = addBox(tailGroup, 0.135, 0.135, 0.3, fur, 0.015, 0.04, -0.14);
  tail1.rotation.x = 0.45;
  const tail2 = addBox(tailGroup, 0.122, 0.122, 0.28, fur, 0.08, 0.24, -0.29);
  tail2.rotation.x = 0.8;
  const tail3 = addBox(tailGroup, 0.11, 0.11, 0.26, fur, 0.15, 0.47, -0.39);
  tail3.rotation.x = 1.12;
  const tail4 = addBox(tailGroup, 0.095, 0.095, 0.24, dark, 0.21, 0.68, -0.44);
  tail4.rotation.x = 1.4;

  let nameSprite = null;
  if (options.name) {
    const nameOptions = Number.isFinite(options.nameFontSize) ? { fontSize: options.nameFontSize } : undefined;
    nameSprite = makeNameSprite(options.name, !!options.isPlayer, nameOptions);
    root.add(nameSprite);
  }

  return { root, rig, head, tailGroup, legPivots, nameSprite, baseScale };
}

function createPedestrianModel(colors) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  addBlobShadow(root, 0.46, 0.46, 0.22);
  const shirt = getMaterial(colors.shirt);
  const pants = getMaterial(colors.pants);
  const skin = getMaterial(colors.skin);
  const hair = getMaterial(colors.hair);
  const dark = getBasicMaterial(0x2b211c);

  addBox(rig, 0.48, 0.62, 0.28, shirt, 0, 1.15, 0);
  addBox(rig, 0.24, 0.06, 0.3, getBasicMaterial(0xf7f1e6), 0, 1.44, 0);
  addBox(rig, 0.14, 0.12, 0.14, skin, 0, 1.5, 0);
  const head = addMesh(rig, getIcosahedronGeometry(0.23, 1), skin, 0, 1.66, 0);
  addBox(rig, 0.44, 0.15, 0.46, hair, 0, 1.84, -0.03);
  for (const side of [-1, 1]) {
    addBox(rig, 0.07, 0.18, 0.24, hair, side * 0.21, 1.72, -0.06);
  }
  addBox(rig, 0.055, 0.055, 0.025, dark, -0.075, 1.7, 0.215);
  addBox(rig, 0.055, 0.055, 0.025, dark, 0.075, 1.7, 0.215);
  addBox(rig, 0.32, 0.36, 0.13, getMaterial(0x52463d), 0, 1.18, -0.2);

  const legPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.13, 0.8, 0);
    rig.add(pivot);
    addBox(pivot, 0.17, 0.68, 0.19, pants, 0, -0.34, 0);
    addBox(pivot, 0.19, 0.1, 0.27, getMaterial(0x3a2f2a), 0, -0.73, 0.04);
    legPivots.push(pivot);
  }

  const armPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.33, 1.4, 0);
    rig.add(pivot);
    addBox(pivot, 0.12, 0.5, 0.14, shirt, 0, -0.25, 0);
    addBox(pivot, 0.11, 0.12, 0.13, skin, 0, -0.54, 0);
    armPivots.push(pivot);
  }

  const photoPhone = new THREE.Group();
  addBox(photoPhone, 0.18, 0.3, 0.035, getBasicMaterial(0x20262d), 0, 0, 0);
  addBox(photoPhone, 0.135, 0.235, 0.02, getBasicMaterial(0x9bd2ee), 0, 0, 0.026);
  photoPhone.position.set(0, -0.63, 0.12);
  photoPhone.rotation.x = -0.42;
  photoPhone.visible = false;
  armPivots[1].add(photoPhone);

  return { root, rig, head, legPivots, armPivots, photoPhone };
}

function createPedHeldFoodModel() {
  const group = new THREE.Group();
  const food = getMaterial(0xd89a4e);
  const paper = getMaterial(0xf2d7a0);
  addBox(group, 0.24, 0.12, 0.32, food, 0, 0, 0);
  addBox(group, 0.08, 0.04, 0.16, paper, 0, 0.08, 0.02);
  group.position.set(0.39, 1.08, 0.17);
  return group;
}

function createTruckModel(cabColor, cargoColor) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  addBlobShadow(root, 1.9, 4.1, 0.27);
  const cab = getMaterial(cabColor);
  const cargo = getMaterial(cargoColor);
  const dark = getMaterial(0x2f2a2a);
  const glass = getMaterial(0x3f5368);
  const lightMat = getBasicMaterial(0xffe7a3);
  const tailMat = getBasicMaterial(0xe2574c);
  const hubMat = getMaterial(0x8c8780);

  // 货厢与驾驶室（本地 +Z 为车头方向；行驶时根节点旋转 180°，朝 -Z 方向）
  addBox(rig, 2.3, 2.15, 4.1, cargo, 0, 2.15, -0.8);
  addBox(rig, 2.2, 1.75, 1.7, cab, 0, 1.75, 2.25);
  addBox(rig, 1.95, 0.68, 0.07, glass, 0, 2.1, 3.115);
  addBox(rig, 0.07, 0.55, 0.95, glass, 1.11, 2.05, 2.25);
  addBox(rig, 0.07, 0.55, 0.95, glass, -1.11, 2.05, 2.25);
  addBox(rig, 2.25, 0.3, 6.0, dark, 0, 0.64, 0.35);
  addBox(rig, 0.04, 0.48, 3.2, cab, 1.17, 2.15, -0.8);
  addBox(rig, 0.04, 0.48, 3.2, cab, -1.17, 2.15, -0.8);
  addBox(rig, 1.95, 0.16, 0.2, dark, 0, 1.02, 3.22);
  addBox(rig, 1.95, 0.16, 0.2, dark, 0, 1.02, -2.94);
  // 货厢竖筋、前格栅、车牌、后视镜与车顶示宽灯
  for (const z of [-2.2, -1.25, -0.3, 0.65]) {
    addBox(rig, 2.34, 2.02, 0.07, dark, 0, 2.15, z);
  }
  for (const gy of [1.26, 1.4, 1.54]) {
    addBox(rig, 0.92, 0.06, 0.06, dark, 0, gy, 3.12);
  }
  addBox(rig, 0.56, 0.18, 0.06, getBasicMaterial(0xf5e9be), 0, 1.03, 3.31);
  for (const side of [-1, 1]) {
    addBox(rig, 0.24, 0.06, 0.06, dark, side * 1.24, 2.08, 2.7);
    addBox(rig, 0.08, 0.34, 0.18, dark, side * 1.36, 2.08, 2.72);
    addBox(rig, 0.04, 0.26, 0.12, glass, side * 1.38, 2.08, 2.68);
    addBox(rig, 0.36, 0.22, 0.08, lightMat, side * 0.72, 1.28, 3.12);
    addBox(rig, 0.36, 0.2, 0.08, tailMat, side * 0.75, 1.25, -2.9);
    addBox(rig, 0.14, 0.08, 0.1, getBasicMaterial(0xffa94d), side * 0.62, 2.66, 2.98);
  }
  addBox(rig, 0.14, 0.08, 0.1, getBasicMaterial(0xffa94d), 0, 2.66, 2.98);
  for (const z of [2.12, -1.75]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(getCylinderGeometry(0.48, 0.48, 0.34, 10), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.04, 0.48, z);
      rig.add(wheel);
      const hub = new THREE.Mesh(getCylinderGeometry(0.22, 0.22, 0.36, 8), hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 1.04, 0.48, z);
      rig.add(hub);
    }
  }
  // 夜间才显示的车灯光束（模块 3）；白天隐藏，避免比白天更抢眼。
  const headlightBeams = [];
  const beamMat = getBasicMaterial(0xffe9a8, {
    transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(getCylinderGeometry(0.7, 0.1, 3.4, 8), beamMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(side * 0.72, 1.28, 4.88);
    beam.visible = false;
    rig.add(beam);
    headlightBeams.push(beam);
  }
  root.rotation.y = Math.PI;
  return { root, rig, headlightBeams };
}

function createDogModel(labelText) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  addBlobShadow(root, 0.88, 0.7, 0.24);
  const fur = getMaterial(0x8b5a36);
  const furDark = getMaterial(0x5d3924);
  const muzzle = getMaterial(0xcba77d);
  const collar = getMaterial(0xb94b3c);
  const dark = getBasicMaterial(0x2a1d17);
  const gold = getBasicMaterial(0xe0b45f);
  const mouthMat = getBasicMaterial(0x3a1714);
  const teethMat = getBasicMaterial(0xfff4dc);

  addBox(rig, 1.05, 0.64, 1.34, fur, 0, 1.02, -0.12);
  addBox(rig, 0.78, 0.5, 0.48, muzzle, 0, 0.94, 0.5);

  const head = new THREE.Group();
  head.position.set(0, 1.5, 0.68);
  rig.add(head);
  addBox(head, 0.62, 0.52, 0.62, fur, 0, 0, 0.04);
  addBox(head, 0.4, 0.28, 0.44, muzzle, 0, -0.12, 0.48);
  addBox(head, 0.18, 0.14, 0.12, dark, 0, -0.05, 0.72);
  const mouthGroup = new THREE.Group();
  mouthGroup.visible = false;
  head.add(mouthGroup);
  addBox(mouthGroup, 0.32, 0.14, 0.2, mouthMat, 0, -0.2, 0.55);
  for (const x of [-0.14, -0.05, 0.05, 0.14]) {
    const tooth = new THREE.Mesh(getConeGeometry(0.035, 0.1, 4), teethMat);
    tooth.position.set(x, -0.235, 0.66);
    tooth.rotation.x = Math.PI;
    mouthGroup.add(tooth);
  }
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.22, 0.26);
  head.add(jaw);
  addBox(jaw, 0.36, 0.12, 0.44, muzzle, 0, -0.08, 0.24);
  for (const x of [-0.12, -0.04, 0.04, 0.12]) {
    const tooth = new THREE.Mesh(getConeGeometry(0.032, 0.09, 4), teethMat);
    tooth.position.set(x, 0.0, 0.45);
    jaw.add(tooth);
  }
  addBox(head, 0.07, 0.07, 0.035, dark, -0.18, 0.08, 0.35);
  addBox(head, 0.07, 0.07, 0.035, dark, 0.18, 0.08, 0.35);
  for (const side of [-1, 1]) {
    addBox(head, 0.13, 0.04, 0.04, furDark, side * 0.18, 0.17, 0.34);
    const ear = addBox(head, 0.2, 0.36, 0.14, furDark, side * 0.25, 0.36, 0.02);
    ear.rotation.z = side * -0.16;
  }
  addBox(rig, 0.72, 0.12, 0.68, collar, 0, 1.31, 0.3);
  addMesh(rig, getCylinderGeometry(0.085, 0.085, 0.05, 8), gold, 0, 1.19, 0.635).rotation.x = Math.PI / 2;

  const legPivots = [];
  for (const [lx, lz] of [[-0.35, 0.42], [0.35, 0.42], [-0.35, -0.44], [0.35, -0.44]]) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.78, lz);
    rig.add(pivot);
    addBox(pivot, 0.22, 0.72, 0.24, fur, 0, -0.36, 0);
    addBox(pivot, 0.25, 0.12, 0.33, furDark, 0, -0.75, 0.04);
    legPivots.push(pivot);
  }

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 1.28, -0.7);
  rig.add(tailGroup);
  const tail = addBox(tailGroup, 0.16, 0.16, 0.78, fur, 0, 0.18, -0.3);
  tail.rotation.x = -0.55;
  const tailTip = addBox(tailGroup, 0.14, 0.14, 0.28, muzzle, 0, 0.54, -0.58);
  tailTip.rotation.x = -0.9;

  const nameSprite = makeNameSprite(labelText || '大狗', false, { fontSize: 28 });
  nameSprite.scale.set(1.35, 0.38, 1);
  nameSprite.position.set(0, 2.55, 0);
  root.add(nameSprite);
  return { root, rig, head, jaw, mouthGroup, legPivots, tailGroup, nameSprite };
}

function createFoodModel(type) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const typeId = FOOD_TYPES[type] ? type : 'normal';
  if (typeId === 'chocolate') {
    const model = createChocolateModel(false);
    return { root: model.root, rig: model.rig };
  }
  if (typeId === 'catnip') {
    const stemMat = getMaterial(0x3f7d52, { emissive: 0x174029, emissiveIntensity: 0.3 });
    const leafMat = getMaterial(0x65b36f, { emissive: 0x2a5d31, emissiveIntensity: 0.45 });
    const leafLightMat = getMaterial(0x9bdc91, { emissive: 0x3d783e, emissiveIntensity: 0.45 });
    addBox(rig, 0.12, 0.45, 0.12, stemMat, 0, 0.28, 0);
    const leaves = [
      [-0.18, 0.48, 0.0, 0.42, 0.08, 0.16, 0.35],
      [0.18, 0.53, 0.0, 0.42, 0.08, 0.16, -0.35],
      [0.0, 0.64, 0.15, 0.16, 0.08, 0.38, 0.15],
      [0.0, 0.64, -0.15, 0.16, 0.08, 0.38, -0.15],
    ];
    for (const [x, y, z, w, h, d, rz] of leaves) {
      const leaf = addBox(rig, w, h, d, leafMat, x, y, z);
      leaf.rotation.z = rz;
    }
    addBox(rig, 0.18, 0.22, 0.18, leafLightMat, 0, 0.83, 0);
    const ring = new THREE.Mesh(
      getRingGeometry(0.42, 0.56, 20),
      getBasicMaterial(0xa8e6a3, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;
    root.add(ring);
    return { root, rig };
  }
  const jerky = typeId === 'fishJerky';
  const fishMat = getMaterial(jerky ? 0xc98654 : 0x62b8cf, {
    emissive: jerky ? 0x6f3b1f : 0x1e6577,
    emissiveIntensity: 0.45,
  });
  const finMat = getMaterial(jerky ? 0x9a5a30 : 0xf1c454, {
    emissive: jerky ? 0x4a2b14 : 0x7d5a11,
    emissiveIntensity: 0.35,
  });
  const dark = getBasicMaterial(0x26343a);
  const white = getBasicMaterial(0xfffaf0);
  const body = new THREE.Mesh(getIcosahedronGeometry(0.34, 0), fishMat);
  body.scale.set(0.62, 0.72, 1.32);
  body.position.y = 0.63;
  rig.add(body);
  const tail = new THREE.Mesh(getConeGeometry(0.2, 0.36, 4), finMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.63, -0.53);
  rig.add(tail);
  const fin = new THREE.Mesh(getConeGeometry(0.12, 0.26, 4), finMat);
  fin.rotation.x = 0.35;
  fin.position.set(0, 0.97, 0.02);
  rig.add(fin);
  for (const side of [-1, 1]) {
    addBox(rig, 0.075, 0.09, 0.06, white, side * 0.19, 0.72, 0.28);
    addBox(rig, 0.04, 0.055, 0.065, dark, side * 0.19, 0.72, 0.31);
    const sideFin = new THREE.Mesh(getConeGeometry(0.09, 0.22, 4), finMat);
    sideFin.rotation.z = side * -1.1;
    sideFin.position.set(side * 0.24, 0.58, 0.04);
    rig.add(sideFin);
  }
  if (jerky) {
    addBox(rig, 0.68, 0.07, 0.08, getBasicMaterial(0x8f4f2d), 0, 0.63, -0.06);
    addBox(rig, 0.54, 0.06, 0.07, getBasicMaterial(0xb47547), 0, 0.63, 0.14);
  }
  const ring = new THREE.Mesh(
    getRingGeometry(0.42, 0.56, 20),
    getBasicMaterial(jerky ? 0xffb766 : 0xffdd87, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  root.add(ring);
  return { root, rig };
}

function createChocolateModel(withLabel) {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const barMat = getMaterial(0x5d3522, { emissive: 0x2b160d, emissiveIntensity: 0.25 });
  const segmentMat = getMaterial(0x7c4a2c, { emissive: 0x3f2415, emissiveIntensity: 0.22 });
  const creamMat = getMaterial(0xf0c58b, { emissive: 0x6d4d25, emissiveIntensity: 0.18 });
  const wrapperMat = getMaterial(0xd4a04f, { emissive: 0x6f4b18, emissiveIntensity: 0.25 });
  addBox(rig, 0.58, 0.24, 0.34, barMat, 0, 0.18, 0);
  addBox(rig, 0.50, 0.045, 0.27, creamMat, 0, 0.31, 0);
  for (const [sx, sz] of [[-0.17, -0.06], [-0.17, 0.065], [0.17, -0.06], [0.17, 0.065]]) {
    addBox(rig, 0.13, 0.05, 0.1, segmentMat, sx, 0.345, sz);
  }
  addBox(rig, 0.16, 0.28, 0.36, wrapperMat, 0, 0.2, 0);
  const ring = new THREE.Mesh(
    getRingGeometry(0.42, 0.56, 20),
    getBasicMaterial(0xffd18a, { transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  root.add(ring);
  let labelSprite = null;
  if (withLabel) {
    labelSprite = makeNameSprite('巧克力', false, { fontSize: 24 });
    labelSprite.scale.set(1.2, 0.36, 1);
    labelSprite.position.set(0, 1.05, 0);
    root.add(labelSprite);
  }
  return { root, rig, labelSprite };
}

function resolveFoodType(value) {
  return value && FOOD_TYPES[value] ? value : 'normal';
}

function getChocolateFoodChance() {
  return clamp(
    (Number(CONFIG.chocolateFoodChance) || 0) * Math.max(0.1, Number(CONFIG.chocolateSpawnMultiplier) || 1),
    0,
    0.5
  );
}

function pickFoodType(source) {
  if (source === 'initial' || source === 'ped' || source === 'wild' || source === 'counter') {
    if (game.rng() < CONFIG.specialFoodChance) {
      return game.rng() < 0.5 ? 'fishJerky' : 'catnip';
    }
    if ((source === 'ped' || source === 'wild') && game.rng() < getChocolateFoodChance()) {
      return 'chocolate';
    }
  }
  return 'normal';
}

function getFoodTypeDef(foodOrType) {
  const type = typeof foodOrType === 'string' ? foodOrType : (foodOrType && foodOrType.type);
  return FOOD_TYPES[type] || FOOD_TYPES.normal;
}

function isSpecialFood(foodOrType) {
  return !!getFoodTypeDef(foodOrType).special;
}

// ============================================================
// 玩家与动态实体
// ============================================================
function createPlayerRecord() {
  const model = createCatModel(PLAYER_PALETTE, { name: '老吴', isPlayer: true });
  scene.add(model.root);
  return Object.assign({
    x: PLAYER_START.x, z: PLAYER_START.z, yaw: 0, targetYaw: 0,
    moving: false, speedFactor: 1, walkPhase: 0,
    flatten: 0, flattenTarget: 0, moveAmount: 0, jumpY: 0,
    elevation: 0, roofId: null,
  }, model);
}

function destroyPlayerRecord() {
  const player = game.player;
  if (!player) return;
  if (player.root && player.root.parent) player.root.parent.remove(player.root);
  disposeNameSprite(player.nameSprite);
}
