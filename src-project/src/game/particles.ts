import * as THREE from "three";
import { CANDY_COLORS } from "./constants";

type Shard = {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  spin: number;
};

type Ring = {
  mesh: THREE.Mesh;
  life: number;
  max: number;
};

const shardGeo = new THREE.TetrahedronGeometry(0.07, 0);
const beadGeo = new THREE.SphereGeometry(0.045, 10, 8);
const ringGeo = new THREE.RingGeometry(0.12, 0.18, 32);

export class ParticleWorld {
  readonly group = new THREE.Group();
  private shards: Shard[] = [];
  private rings: Ring[] = [];
  private mats: THREE.MeshPhysicalMaterial[] = [];

  constructor() {
    for (const c of CANDY_COLORS) {
      this.mats.push(
        new THREE.MeshPhysicalMaterial({
          color: c.hex,
          roughness: 0.12,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
          emissive: c.glow,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 1,
        }),
      );
    }
  }

  burst(x: number, y: number, color: number, count = 10): void {
    const mat = this.mats[Math.max(0, Math.min(5, color))] ?? this.mats[0]!;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(i % 3 === 0 ? beadGeo : shardGeo, mat);
      mesh.position.set(x, y, 0.1);
      this.group.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.6 + Math.random() * 3.4;
      this.shards.push({
        mesh,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + 1.2,
        vz: (Math.random() - 0.5) * 2.2,
        life: 0,
        max: 0.55 + Math.random() * 0.35,
        spin: (Math.random() - 0.5) * 10,
      });
    }
    this.shockwave(x, y, color);
  }

  sparks(x: number, y: number, gold: boolean): void {
    const mat = gold ? this.mats[2]! : this.mats[4]!;
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(beadGeo, mat);
      mesh.position.set(x, y, 0.2);
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.4 + Math.random() * 2.2,
        vz: (Math.random() - 0.5) * 1.4,
        life: 0,
        max: 0.4 + Math.random() * 0.25,
        spin: 0,
      });
    }
  }

  shockwave(x: number, y: number, color: number): void {
    const c = CANDY_COLORS[Math.max(0, Math.min(5, color))] ?? CANDY_COLORS[0]!;
    const mat = new THREE.MeshBasicMaterial({
      color: c.glow,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(x, y, 0.25);
    this.group.add(mesh);
    this.rings.push({ mesh, life: 0, max: 0.38 });
  }

  update(dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]!;
      s.life += dt;
      s.vy -= 9.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.spin * dt;
      s.mesh.rotation.y += s.spin * 0.7 * dt;
      const k = 1 - s.life / s.max;
      s.mesh.scale.setScalar(Math.max(0.05, k));
      if (s.life >= s.max) {
        this.group.remove(s.mesh);
        this.shards.splice(i, 1);
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life += dt;
      const t = r.life / r.max;
      r.mesh.scale.setScalar(1 + t * 7);
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.8 * (1 - t));
      if (r.life >= r.max) {
        this.group.remove(r.mesh);
        mat.dispose();
        this.rings.splice(i, 1);
      }
    }
  }
}
