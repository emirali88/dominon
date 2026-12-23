import * as THREE from '/vendor/three.module.js';

const makeMaterial = (color, metalness = .55, roughness = .38) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// The character pack uses the same named humanoid skeleton in every GLB.
// Armor is parented to the animated bones, so it follows the character naturally.
export function attachBattleArmor(rig, team, index) {
  const attacker = team === 'attacker';
  const steel = makeMaterial(attacker ? 0x879ba5 : 0x9a8b78, .76, .29);
  const edge = makeMaterial(attacker ? 0xd4bd83 : 0x9eaaad, .7, .3);
  const leather = makeMaterial(attacker ? 0x345575 : 0x743e35, .12, .72);
  const accent = makeMaterial(attacker ? 0x3f79a8 : 0xa34b40, .28, .5);

  const head = rig.getObjectByName('Cabeca');
  if (head) {
    const helmet = new THREE.Group();
    helmet.position.set(0, .075, 0);

    const dome = addMesh(
      helmet,
      new THREE.SphereGeometry(.145, 16, 10, 0, Math.PI * 2, 0, Math.PI * .62),
      steel,
      0, .015, 0
    );
    dome.scale.set(1.04, 1, 1.02);

    const rim = addMesh(helmet, new THREE.TorusGeometry(.132, .016, 8, 20), edge, 0, -.006, 0);
    rim.rotation.x = Math.PI / 2;

    addMesh(helmet, new THREE.BoxGeometry(.25, .035, .045), edge, 0, -.005, .112);
    for (const side of [-1, 1]) {
      const cheek = addMesh(
        helmet,
        new THREE.BoxGeometry(.045, .125, .075),
        steel,
        side * .118, -.072, .025
      );
      cheek.rotation.z = side * -.08;
    }

    // A small decorative crest gives each unit a clear team silhouette.
    if (index % 3 !== 1) {
      const crest = addMesh(
        helmet,
        new THREE.ConeGeometry(.052, .19, 7),
        accent,
        0, .185, -.018
      );
      crest.rotation.z = -.08;
    }
    head.add(helmet);
  }

  const chest = rig.getObjectByName('Peito');
  if (chest) {
    const cuirass = new THREE.Group();
    cuirass.position.set(0, -.025, .095);

    addMesh(cuirass, new THREE.BoxGeometry(.36, .34, .075), steel, 0, 0, 0);
    addMesh(cuirass, new THREE.BoxGeometry(.39, .035, .082), edge, 0, .145, .006);
    addMesh(cuirass, new THREE.BoxGeometry(.39, .035, .082), edge, 0, -.145, .006);
    addMesh(cuirass, new THREE.CircleGeometry(.055, 8), accent, 0, .015, .041);

    const strap = addMesh(cuirass, new THREE.BoxGeometry(.045, .32, .018), leather, .12, 0, .052);
    strap.rotation.z = -.16;
    chest.add(cuirass);
  }

  for (const side of [-1, 1]) {
    const shoulder = rig.getObjectByName(side < 0 ? 'Ombro_E' : 'Ombro_D');
    if (!shoulder) continue;
    const pauldron = addMesh(
      shoulder,
      new THREE.SphereGeometry(.115, 10, 8),
      steel,
      0, -.018, 0
    );
    pauldron.scale.set(1.12, .72, 1.18);
    addMesh(
      shoulder,
      new THREE.BoxGeometry(.16, .025, .12),
      edge,
      0, -.075, .015
    );
  }
}
