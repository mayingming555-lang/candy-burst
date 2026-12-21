import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { BOMB, CANDY_COLORS, CANDY_R, RAINBOW } from "./constants";
import { makeStripeMaps, makeSugarMaps } from "./textures";

const sphereGeo = new THREE.SphereGeometry(CANDY_R, 48, 32);
const gemGeo = new THREE.IcosahedronGeometry(CANDY_R * 1.08, 0);
const pillowGeo = new RoundedBoxGeometry(CANDY_R * 1.78, CANDY_R * 1.22, CANDY_R * 1.38, 6, CANDY_R * 0.42);
const beanGeo = new THREE.CapsuleGeometry(CANDY_R * 0.62, CANDY_R * 0.95, 10, 24);
const coreGeo = new THREE.SphereGeometry(CANDY_R * 0.42, 20, 16);
const twistGeo = new THREE.ConeGeometry(CANDY_R * 0.34, CANDY_R * 0.55, 10);
const starGeo = new THREE.OctahedronGeometry(CANDY_R * 0.28, 0);

type CandyKit = {
  shell: THREE.MeshPhysicalMaterial[];
  core: THREE.MeshStandardMaterial[];
  rainbow: THREE.MeshPhysicalMaterial;
  bomb: THREE.MeshPhysicalMaterial;
  star: THREE.MeshStandardMaterial;
};

let kit: CandyKit | null = null;

function hexCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}

export function getCandyKit(): CandyKit {
  if (kit) return kit;
  const shell: THREE.MeshPhysicalMaterial[] = [];
  const core: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < CANDY_COLORS.length; i++) {
    const c = CANDY_COLORS[i]!;
    const stripe = makeStripeMaps(hexCss(c.hex), hexCss(c.stripe));
    const sugar = makeSugarMaps(hexCss(c.hex), hexCss(c.stripe));
    const useStripe = i === 0 || i === 5;
    const useSugar = i === 4;
    const jelly = i === 1 || i === 3;
    const mat = new THREE.MeshPhysicalMaterial({
      color: useStripe || useSugar ? 0xffffff : c.hex,
      map: useStripe ? stripe.map : useSugar ? sugar.map : null,
      normalMap: useStripe ? stripe.normal : useSugar ? sugar.normal : null,
      normalScale: new THREE.Vector2(useStripe ? 0.55 : 0.85, useStripe ? 0.55 : 0.85),
      roughness: jelly ? 0.06 : 0.08,
      metalness: 0.0,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      transmission: jelly ? 0.38 : i === 2 ? 0.1 : 0.12,
      thickness: jelly ? 0.85 : 0.42,
      ior: 1.52,
      attenuationColor: new THREE.Color(c.hex),
      attenuationDistance: jelly ? 0.42 : 0.7,
      envMapIntensity: 2.15,
      sheen: 0.22,
      sheenColor: new THREE.Color(c.glow),
      sheenRoughness: 0.28,
      specularIntensity: 1,
      specularColor: new THREE.Color(0xffffff),
      emissive: new THREE.Color(c.hex),
      emissiveIntensity: 0.06,
      flatShading: i === 1,
    });
    shell.push(mat);
    core.push(
      new THREE.MeshStandardMaterial({
        color: c.glow,
        emissive: c.glow,
        emissiveIntensity: 0.85,
        roughness: 0.35,
        metalness: 0,
      }),
    );
  }

  const rainbow = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.025,
    transmission: 0.22,
    thickness: 0.7,
    ior: 1.5,
    iridescence: 1,
    iridescenceIOR: 1.4,
    iridescenceThicknessRange: [120, 480],
    envMapIntensity: 2.3,
    emissive: new THREE.Color(0x8866ff),
    emissiveIntensity: 0.12,
  });

  const bomb = new THREE.MeshPhysicalMaterial({
    color: 0x2a1830,
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.6,
    emissive: new THREE.Color(0xff7a2a),
    emissiveIntensity: 0.18,
  });

  const star = new THREE.MeshStandardMaterial({
    color: 0xffe08a,
    emissive: 0xffc14a,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.65,
  });

  kit = { shell, core, rainbow, bomb, star };
  return kit;
}

function makeRim(color: number, radius: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - world.xyz);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.6);
        gl_FragColor = vec4(uColor, fres * 0.72);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 18), mat);
}

export function createCandyMesh(color: number, scale = 1): THREE.Group {
  const mats = getCandyKit();
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  if (color === RAINBOW) {
    const mesh = new THREE.Mesh(sphereGeo, mats.rainbow);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const core = new THREE.Mesh(coreGeo, mats.star);
    group.add(core);
    group.add(makeRim(0xffe6ff, CANDY_R * 1.04));
    group.userData.kind = "rainbow";
    return group;
  }

  if (color === BOMB) {
    const mesh = new THREE.Mesh(sphereGeo, mats.bomb);
    mesh.castShadow = true;
    group.add(mesh);
    const star = new THREE.Mesh(starGeo, mats.star);
    star.scale.setScalar(1.15);
    group.add(star);
    group.userData.kind = "bomb";
    return group;
  }

  const idx = ((color % 6) + 6) % 6;
  const mat = mats.shell[idx]!;
  let body: THREE.Mesh;
  if (idx === 1) body = new THREE.Mesh(gemGeo, mat);
  else if (idx === 2) body = new THREE.Mesh(pillowGeo, mat);
  else if (idx === 3) {
    body = new THREE.Mesh(beanGeo, mat);
    body.rotation.z = Math.PI / 2;
  } else body = new THREE.Mesh(sphereGeo, mat);

  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const core = new THREE.Mesh(coreGeo, mats.core[idx]!);
  group.add(core);
  group.add(makeRim(CANDY_COLORS[idx]!.glow, CANDY_R * 1.05));

  if (idx === 5) {
    const twistMat = mat;
    const left = new THREE.Mesh(twistGeo, twistMat);
    const right = new THREE.Mesh(twistGeo, twistMat);
    left.position.x = -CANDY_R * 0.92;
    right.position.x = CANDY_R * 0.92;
    left.rotation.z = Math.PI / 2;
    right.rotation.z = -Math.PI / 2;
    left.castShadow = true;
    right.castShadow = true;
    group.add(left, right);
  }

  group.userData.kind = "candy";
  group.userData.color = idx;
  return group;
}

export function setCandyOpacity(_group: THREE.Group, _opacity: number): void {
  // Shared physical materials stay fully opaque; burst uses scale instead.
}
