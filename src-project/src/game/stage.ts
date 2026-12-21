import * as THREE from "three";
import {
  CANNON_Y,
  FLOOR_Y,
  PEG_R,
  PREVIEW_X,
  PREVIEW_Y,
  SLOT_MULT,
  SLOT_Y,
  WALL_X,
  slotCenterX,
} from "./constants";
import { makeBackdropTexture, makeLabelTexture } from "./textures";

export type Peg = {
  x: number;
  y: number;
  mesh: THREE.Group;
  flash: number;
};

export type SlotView = {
  group: THREE.Group;
  pad: THREE.Mesh;
  glow: THREE.Mesh;
  flash: number;
  mult: number;
};

export type Stage = {
  root: THREE.Group;
  pegs: Peg[];
  slots: SlotView[];
  cannon: THREE.Group;
  barrel: THREE.Group;
  muzzle: THREE.Group;
  preview: THREE.Group;
  recoil: number;
};

function glassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xd7f3ff,
    roughness: 0.18,
    metalness: 0.04,
    transmission: 0.62,
    thickness: 0.55,
    ior: 1.42,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
    attenuationColor: new THREE.Color(0xb9e7ff),
    attenuationDistance: 1.4,
  });
}

function ceramic(color: number, roughness = 0.28): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.25,
  });
}

export function buildStage(scene: THREE.Scene): Stage {
  const root = new THREE.Group();
  scene.add(root);

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(12.5, 18.5),
    new THREE.MeshBasicMaterial({ map: makeBackdropTexture() }),
  );
  backdrop.position.set(0, -0.2, -1.35);
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const backPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(8.35, 15.5),
    new THREE.MeshStandardMaterial({
      map: makeBackdropTexture(),
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.12,
    }),
  );
  backPlate.position.set(0, -0.2, -0.68);
  backPlate.receiveShadow = true;
  root.add(backPlate);

  const glass = glassMaterial();
  const railH = 15.7;
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.28, railH, 0.72), glass);
  const right = left.clone();
  left.position.set(-WALL_X - 0.2, -0.15, 0.05);
  right.position.set(WALL_X + 0.2, -0.15, 0.05);
  left.castShadow = true;
  right.castShadow = true;
  root.add(left, right);

  const top = new THREE.Mesh(new THREE.BoxGeometry(WALL_X * 2 + 0.7, 0.28, 0.72), glass);
  top.position.set(0, 7.42, 0.05);
  root.add(top);

  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4fbff,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: 0x7ec8ff,
    emissiveIntensity: 0.22,
  });
  const lipGeo = new THREE.BoxGeometry(0.055, railH, 0.08);
  const lip = new THREE.Mesh(lipGeo, edgeMat);
  lip.position.set(-WALL_X + 0.02, -0.15, 0.4);
  const lipR = lip.clone();
  lipR.position.x = WALL_X - 0.02;
  const lipTop = new THREE.Mesh(new THREE.BoxGeometry(WALL_X * 2, 0.055, 0.08), edgeMat);
  lipTop.position.set(0, 7.22, 0.4);
  root.add(lip, lipR, lipTop);

  const pegs: Peg[] = [];
  const pegBody = ceramic(0xf7f1ea, 0.18);
  const pegCap = new THREE.MeshPhysicalMaterial({
    color: 0xfff1c4,
    metalness: 0.78,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 2.1,
  });
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const count = r % 2 === 0 ? 7 : 6;
    const y = 0.55 - r * 0.92;
    const span = WALL_X * 2 - 1.15;
    for (let i = 0; i < count; i++) {
      const x = -span / 2 + (span / (count - 1)) * i;
      const mesh = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(PEG_R * 0.78, PEG_R * 0.95, 0.5, 22), pegBody);
      stem.rotation.x = Math.PI / 2;
      stem.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(PEG_R * 1.15, 22, 16), pegCap);
      cap.position.z = 0.24;
      cap.castShadow = true;
      mesh.add(stem, cap);
      mesh.position.set(x, y, -0.05);
      root.add(mesh);
      pegs.push({ x, y, mesh, flash: 0 });
    }
  }

  const slots: SlotView[] = [];
  const slotW = (WALL_X * 2) / SLOT_MULT.length;
  for (let i = 0; i < SLOT_MULT.length; i++) {
    const mult = SLOT_MULT[i]!;
    const gold = mult === 10;
    const group = new THREE.Group();
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(slotW - 0.08, 0.42, 0.7),
      new THREE.MeshPhysicalMaterial({
        color: gold ? 0xffc857 : 0x2a6f9a,
        roughness: 0.22,
        metalness: gold ? 0.72 : 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        emissive: gold ? 0xffb020 : 0x1a6cff,
        emissiveIntensity: gold ? 0.55 : 0.28,
        envMapIntensity: 1.4,
      }),
    );
    pad.castShadow = true;
    pad.receiveShadow = true;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(slotW - 0.16, 0.18),
      new THREE.MeshBasicMaterial({
        color: gold ? 0xffe08a : 0x8ad8ff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    glow.position.set(0, 0.24, 0.36);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(slotW - 0.18, 0.28),
      new THREE.MeshBasicMaterial({
        map: makeLabelTexture(`×${mult}`, gold),
        transparent: true,
        depthWrite: false,
      }),
    );
    label.position.set(0, 0.02, 0.38);
    group.add(pad, glow, label);
    group.position.set(slotCenterX(i), SLOT_Y, 0.05);
    root.add(group);
    slots.push({ group, pad, glow, flash: 0, mult });

    if (i > 0) {
      const div = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.7, 0.55),
        glass,
      );
      div.position.set(-WALL_X + slotW * i, SLOT_Y + 0.12, 0.08);
      root.add(div);
    }
  }

  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(WALL_X * 2 + 0.5, 0.22, 0.9),
    ceramic(0x2a2034, 0.35),
  );
  tray.position.set(0, FLOOR_Y, 0);
  tray.receiveShadow = true;
  root.add(tray);

  const cannon = new THREE.Group();
  cannon.position.set(0, CANNON_Y, 0.42);
  const gold = new THREE.MeshPhysicalMaterial({
    color: 0xffd27a,
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.9,
  });
  const porcelain = ceramic(0xe9d7c6, 0.24);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.66, 0.2, 36), porcelain);
  base.rotation.x = Math.PI / 2;
  base.position.z = -0.04;
  base.castShadow = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 36, 24), porcelain);
  dome.scale.set(1.05, 1.05, 0.7);
  dome.position.z = 0.04;
  dome.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.034, 12, 42), gold);
  ring.position.z = 0.2;
  const foot = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 10, 40), gold);
  foot.position.z = 0.0;
  cannon.add(base, dome, ring, foot);

  const barrel = new THREE.Group();
  barrel.position.z = 0.18;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.92, 28), porcelain);
  tube.position.y = 0.58;
  tube.castShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.026, 10, 28), gold);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.36;
  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 10, 28), gold);
  muzzleRing.rotation.x = Math.PI / 2;
  muzzleRing.position.y = 1.02;
  barrel.add(tube, band, muzzleRing);
  const muzzle = new THREE.Group();
  muzzle.position.set(0, 0.78, 0.12);
  barrel.add(muzzle);
  cannon.add(barrel);
  root.add(cannon);

  const preview = new THREE.Group();
  preview.position.set(PREVIEW_X, PREVIEW_Y, 0.4);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 24), ceramic(0xefe6dc, 0.3));
  stand.rotation.x = Math.PI / 2;
  preview.add(stand);
  root.add(preview);

  return { root, pegs, slots, cannon, barrel, muzzle, preview, recoil: 0 };
}

export function updateStageFx(stage: Stage, dt: number): void {
  for (const peg of stage.pegs) {
    if (peg.flash > 0) {
      peg.flash = Math.max(0, peg.flash - dt * 3.2);
      const s = 1 + peg.flash * 0.28;
      peg.mesh.scale.setScalar(s);
      const cap = peg.mesh.children[1] as THREE.Mesh;
      const mat = cap.material as THREE.MeshPhysicalMaterial;
      mat.emissive = new THREE.Color(0xffe08a);
      mat.emissiveIntensity = peg.flash * 1.6;
    } else {
      peg.mesh.scale.setScalar(1);
    }
  }
  for (const slot of stage.slots) {
    if (slot.flash > 0) {
      slot.flash = Math.max(0, slot.flash - dt * 2.4);
      slot.group.scale.y = 1 - slot.flash * 0.18;
      const mat = slot.pad.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = (slot.mult === 10 ? 0.55 : 0.28) + slot.flash * 1.4;
      (slot.glow.material as THREE.MeshBasicMaterial).opacity = 0.45 + slot.flash * 0.5;
    } else {
      slot.group.scale.y = 1;
    }
  }
  if (stage.recoil > 0) {
    stage.recoil = Math.max(0, stage.recoil - dt * 4.5);
    const k = stage.recoil;
    stage.cannon.scale.set(1 + k * 0.12, 1 - k * 0.16, 1 + k * 0.08);
  } else {
    stage.cannon.scale.set(1, 1, 1);
  }
}
