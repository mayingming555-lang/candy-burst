import * as THREE from "three";

function glowPlane(
  scene: THREE.Scene,
  w: number,
  h: number,
  color: number,
  intensity: number,
  position: THREE.Vector3,
): void {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  mat.color.multiplyScalar(intensity);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.copy(position);
  mesh.lookAt(0, 0, 0);
  scene.add(mesh);
}

export function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x040208);

  glowPlane(env, 8.2, 4.6, 0xfff6ee, 3.4, new THREE.Vector3(-5.6, 6.2, 4.2));
  glowPlane(env, 5.4, 6.8, 0xd9eeff, 1.6, new THREE.Vector3(6.6, 1.1, 3.4));
  glowPlane(env, 10, 1.8, 0xffe0f4, 2.6, new THREE.Vector3(0.2, 3.2, -7.4));
  glowPlane(env, 12, 1.15, 0xffffff, 4.2, new THREE.Vector3(0, 8.6, 1.2));
  glowPlane(env, 3.4, 3.4, 0xfff1d2, 2.4, new THREE.Vector3(2.8, 6.4, 5.4));
  glowPlane(env, 16, 16, 0x1a1024, 0.35, new THREE.Vector3(0, -9, 0));

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  ringMat.color.multiplyScalar(3.6);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.12, 16, 64), ringMat);
  ring.position.set(-0.6, 2.2, 6.2);
  env.add(ring);

  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  catchMat.color.multiplyScalar(8);
  const catchLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), catchMat);
  catchLight.position.set(-2.4, 4.6, 5.5);
  env.add(catchLight);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.018, 0.1, 50);
  pmrem.dispose();
  env.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
  });
  return target.texture;
}
