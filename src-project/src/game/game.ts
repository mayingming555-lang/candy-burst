import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { AudioEngine } from "./audio";
import { createCandyMesh } from "./candies";
import {
  BEST_KEY,
  BOMB,
  CANNON_X,
  CANNON_Y,
  CANDY_R,
  CEILING_Y,
  PREVIEW_X,
  PREVIEW_Y,
  RAINBOW,
  SLOT_CATCH_Y,
  SLOT_MULT,
  WALL_X,
  cellPos,
  colsInRow,
  neighbors,
  slotCenterX,
  slotIndexForX,
  type Phase,
} from "./constants";
import { Hud } from "./hud";
import { levelFor, randomFormation } from "./levels";
import { ParticleWorld } from "./particles";
import { buildStage, updateStageFx, type Stage } from "./stage";
import { buildStudioEnvironment } from "./studio";

type GridCandy = {
  col: number;
  row: number;
  color: number;
  group: THREE.Group;
};

type Faller = {
  group: THREE.Group;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  color: number;
  hits: number;
};

type Shot = {
  group: THREE.Group;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
};

const SPEED = 17.5;
const GRAVITY = -22;

export class CandyBurstGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly stage: Stage;
  private readonly particles = new ParticleWorld();
  private readonly audio = new AudioEngine();
  private readonly hud: Hud;
  private readonly raycaster = new THREE.Raycaster();
  private readonly aimBeads: THREE.Mesh[] = [];
  private readonly clock = new THREE.Clock();

  private grid: Array<Array<GridCandy | null>> = [];
  private fallers: Faller[] = [];
  private shot: Shot | null = null;
  private phase: Phase = "title";
  private level = 0;
  private score = 0;
  private best = 0;
  private shots = 0;
  private levelScoreStart = 0;
  private bestBurst = 0;
  private bestCombo = 0;
  private currentColor = 0;
  private nextColor = 1;
  private aimAngle = 0;
  private pointerDown = false;
  private touchAiming = false;
  private shake = 0;
  private hitstop = 0;
  private resolveToken = 0;
  private comboLive = 0;
  private muzzleCandy: THREE.Group | null = null;
  private previewCandy: THREE.Group | null = null;
  private running = true;
  private accum = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.canvas = canvas;
    this.best = Number(localStorage.getItem(BEST_KEY) || "0") || 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x100814, 1);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    this.scene.environment = buildStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 1.05;

    this.addLights();
    this.stage = buildStage(this.scene);
    this.scene.add(this.particles.group);
    this.buildAimBeads();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.38, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.hud = new Hud(hudRoot, {
      onShuffle: () => this.shuffle(),
      onMute: () => this.toggleMute(),
      onMusic: () => this.toggleMusic(),
      onNext: () => this.nextLevel(),
      onReplay: () => this.replayLevel(),
      onRestart: () => this.restartRun(),
      onStart: () => this.startRun(),
    });
    this.hud.setAudio(this.audio.muted, this.audio.musicOn);

    this.bindInput();
    this.resize();
    this.loadLevel(0, false);
    this.syncHud();
    this.loop();

    window.__candyBurst = {
      ready: true,
      start: () => this.startRun(),
      aim: (angle: number) => {
        this.aimAngle = THREE.MathUtils.clamp(angle, -1.2, 1.2);
        this.updateAimVisual();
      },
      shoot: () => this.tryShoot(),
      setCandy: (color: number) => {
        this.currentColor = color;
        this.refreshLoadedCandies();
      },
      candies: () => {
        const out: Array<{ col: number; row: number; color: number; x: number; y: number }> = [];
        for (const row of this.grid) {
          for (const cell of row) {
            if (!cell) continue;
            out.push({
              col: cell.col,
              row: cell.row,
              color: cell.color,
              x: cell.group.position.x,
              y: cell.group.position.y,
            });
          }
        }
        return out;
      },
      state: () => ({
        phase: this.phase,
        score: this.score,
        shots: this.shots,
        level: this.level + 1,
        candies: this.countCandies(),
        falling: this.fallers.length,
        angle: this.aimAngle,
      }),
    };
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0xffe8f4, 0x1a1020, 0.55);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4ea, 1.85);
    key.position.set(-4.2, 7.5, 6.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    key.shadow.camera.left = -7;
    key.shadow.camera.right = 7;
    key.shadow.camera.top = 9;
    key.shadow.camera.bottom = -9;
    key.shadow.bias = -0.00025;
    key.shadow.radius = 3.5;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xb9dcff, 0.7);
    fill.position.set(5, 1.5, 4);
    this.scene.add(fill);

    const rim = new THREE.PointLight(0xffc8ea, 8, 16, 2);
    rim.position.set(0, 2.5, -2.2);
    this.scene.add(rim);

    const gold = new THREE.PointLight(0xffc56a, 2.4, 7, 2);
    gold.position.set(0, -6.6, 2.4);
    this.scene.add(gold);

    const spec = new THREE.PointLight(0xffffff, 22, 18, 1.4);
    spec.position.set(-2.4, 6.2, 5.2);
    this.scene.add(spec);

    const spec2 = new THREE.PointLight(0xfff6ea, 10, 14, 1.5);
    spec2.position.set(2.2, 4.4, 4.6);
    this.scene.add(spec2);

    const side = new THREE.PointLight(0xffd0ea, 5, 12, 2);
    side.position.set(2.8, 3.2, 3.2);
    this.scene.add(side);
  }

  private buildAimBeads(): void {
    const geo = new THREE.SphereGeometry(0.07, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff4b8,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 28; i++) {
      const bead = new THREE.Mesh(geo, mat);
      bead.visible = false;
      this.scene.add(bead);
      this.aimBeads.push(bead);
    }
  }

  private bindInput(): void {
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", block);
    document.addEventListener("touchmove", block, { passive: false });
    window.addEventListener("resize", () => this.resize());

    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    this.canvas.addEventListener("pointermove", (e) => this.onPointerMove(e));
    window.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private onPointerDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.phase === "title") {
      this.startRun();
      return;
    }
    if (this.phase !== "aim") return;
    const p = this.screenToBoard(e.clientX, e.clientY);
    if (Math.hypot(p.x - PREVIEW_X, p.y - PREVIEW_Y) < 0.62) {
      this.swapCandy();
      return;
    }
    this.pointerDown = true;
    this.touchAiming = e.pointerType !== "mouse";
    this.aimAt(p.x, p.y);
    if (e.pointerType === "mouse") this.tryShoot();
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.phase !== "aim") return;
    if (e.pointerType === "mouse" || this.pointerDown) {
      const p = this.screenToBoard(e.clientX, e.clientY);
      this.aimAt(p.x, p.y);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.touchAiming && this.phase === "aim") {
      const p = this.screenToBoard(e.clientX, e.clientY);
      this.aimAt(p.x, p.y);
      this.tryShoot();
    }
    this.touchAiming = false;
  }

  private screenToBoard(clientX: number, clientY: number): THREE.Vector3 {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.raycaster.ray.intersectPlane(plane, hit);
    return hit;
  }

  private aimAt(x: number, y: number): void {
    const dx = x - CANNON_X;
    const dy = y - CANNON_Y;
    if (dy < 0.35) return;
    this.aimAngle = THREE.MathUtils.clamp(Math.atan2(dx, dy), -1.22, 1.22);
    this.updateAimVisual();
  }

  private updateAimVisual(): void {
    this.stage.barrel.rotation.z = -this.aimAngle;
    const path = this.predictPath();
    for (let i = 0; i < this.aimBeads.length; i++) {
      const bead = this.aimBeads[i]!;
      const pt = path[i];
      if (!pt || this.phase !== "aim") {
        bead.visible = false;
        continue;
      }
      bead.visible = true;
      bead.position.set(pt.x, pt.y, 0.28);
      const s = 1 - i / this.aimBeads.length;
      bead.scale.setScalar(0.7 + s * 0.7);
    }
  }

  private predictPath(): Array<{ x: number; y: number }> {
    const pts: Array<{ x: number; y: number }> = [];
    let x = CANNON_X;
    let y = CANNON_Y + 0.7;
    let vx = Math.sin(this.aimAngle);
    let vy = Math.cos(this.aimAngle);
    const step = 0.16;
    for (let i = 0; i < 80 && pts.length < this.aimBeads.length; i++) {
      x += vx * step;
      y += vy * step;
      if (x < -WALL_X + CANDY_R) {
        x = -WALL_X + CANDY_R;
        vx = Math.abs(vx);
      } else if (x > WALL_X - CANDY_R) {
        x = WALL_X - CANDY_R;
        vx = -Math.abs(vx);
      }
      if (i % 2 === 0) pts.push({ x, y });
      if (y + CANDY_R >= CEILING_Y || this.hitCandy(x, y)) break;
    }
    return pts;
  }

  private hitCandy(x: number, y: number): GridCandy | null {
    let best: GridCandy | null = null;
    let bestD = CANDY_R * 1.92;
    for (const row of this.grid) {
      for (const cell of row) {
        if (!cell) continue;
        const p = cell.group.position;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = cell;
        }
      }
    }
    return best;
  }

  private startRun(): void {
    this.audio.unlock();
    this.hud.hideTitle();
    this.hud.hideResult();
    if (this.phase === "title") {
      this.phase = "aim";
      this.updateAimVisual();
    }
  }

  private toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.hud.setAudio(this.audio.muted, this.audio.musicOn);
  }

  private toggleMusic(): void {
    this.audio.unlock();
    this.audio.setMusicOn(!this.audio.musicOn);
    this.hud.setAudio(this.audio.muted, this.audio.musicOn);
  }

  private shuffle(): void {
    if (this.phase !== "aim" && this.phase !== "title") return;
    const grid = randomFormation(this.level + 1);
    this.clearGridMeshes();
    this.populate(grid);
    this.currentColor = this.rollColor();
    this.nextColor = this.rollColor();
    this.refreshLoadedCandies();
  }

  private loadLevel(index: number, keepScore: boolean): void {
    this.resolveToken += 1;
    this.level = index;
    const def = levelFor(index);
    this.shots = def.shots;
    if (!keepScore) {
      this.score = 0;
      this.levelScoreStart = 0;
    } else {
      this.levelScoreStart = this.score;
    }
    this.bestBurst = 0;
    this.bestCombo = 0;
    this.clearGridMeshes();
    this.clearFallers();
    this.populate(def.grid);
    this.currentColor = this.rollColor();
    this.nextColor = this.rollColor();
    this.refreshLoadedCandies();
    this.phase = this.phase === "title" ? "title" : "aim";
    this.syncHud();
    this.updateAimVisual();
  }

  private populate(layout: Array<Array<number | null>>): void {
    this.grid = layout.map((row, r) =>
      row.map((color, c) => {
        if (color === null) return null;
        const group = createCandyMesh(color);
        const p = cellPos(c, r);
        group.position.set(p.x, p.y, 0);
        this.scene.add(group);
        return { col: c, row: r, color, group };
      }),
    );
  }

  private clearGridMeshes(): void {
    for (const row of this.grid) {
      for (const cell of row) {
        if (cell) this.scene.remove(cell.group);
      }
    }
    this.grid = [];
  }

  private clearFallers(): void {
    for (const f of this.fallers) this.scene.remove(f.group);
    this.fallers = [];
    if (this.shot) {
      this.scene.remove(this.shot.group);
      this.shot = null;
    }
  }

  private refreshLoadedCandies(): void {
    if (this.muzzleCandy) this.stage.muzzle.remove(this.muzzleCandy);
    if (this.previewCandy) this.stage.preview.remove(this.previewCandy);
    this.muzzleCandy = createCandyMesh(this.currentColor, 0.58);
    this.previewCandy = createCandyMesh(this.nextColor, 0.62);
    this.previewCandy.position.set(0, 0.28, 0.08);
    this.stage.muzzle.add(this.muzzleCandy);
    this.stage.preview.add(this.previewCandy);
  }

  private swapCandy(): void {
    const t = this.currentColor;
    this.currentColor = this.nextColor;
    this.nextColor = t;
    this.refreshLoadedCandies();
    this.audio.swap();
  }

  private rollColor(): number {
    const present = new Set<number>();
    for (const row of this.grid) {
      for (const cell of row) {
        if (cell && cell.color < 6) present.add(cell.color);
      }
    }
    const pool = present.size ? [...present] : [0, 1, 2, 3, 4, 5];
    if (this.bestBurst >= 8 && Math.random() < 0.28) return Math.random() < 0.55 ? RAINBOW : BOMB;
    return pool[Math.floor(Math.random() * pool.length)] ?? 0;
  }

  private tryShoot(): void {
    if (this.phase !== "aim" || this.shots <= 0) return;
    this.shots -= 1;
    this.syncHud();
    this.phase = "fly";
    this.audio.shoot();
    this.stage.recoil = 1;
    if (this.muzzleCandy) this.muzzleCandy.visible = false;
    const group = createCandyMesh(this.currentColor);
    const x = CANNON_X + Math.sin(this.aimAngle) * 0.72;
    const y = CANNON_Y + Math.cos(this.aimAngle) * 0.72;
    group.position.set(x, y, 0);
    this.scene.add(group);
    this.shot = {
      group,
      x,
      y,
      vx: Math.sin(this.aimAngle) * SPEED,
      vy: Math.cos(this.aimAngle) * SPEED,
      color: this.currentColor,
    };
    for (const bead of this.aimBeads) bead.visible = false;
  }

  private updateShot(dt: number): void {
    const shot = this.shot;
    if (!shot) return;
    const steps = 3;
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      shot.x += shot.vx * h;
      shot.y += shot.vy * h;
      if (shot.x < -WALL_X + CANDY_R) {
        shot.x = -WALL_X + CANDY_R;
        shot.vx = Math.abs(shot.vx);
        this.audio.clack(0.92);
      } else if (shot.x > WALL_X - CANDY_R) {
        shot.x = WALL_X - CANDY_R;
        shot.vx = -Math.abs(shot.vx);
        this.audio.clack(1.05);
      }
      const hit = this.hitCandy(shot.x, shot.y);
      if (hit || shot.y + CANDY_R >= CEILING_Y) {
        this.landShot(hit);
        return;
      }
    }
    shot.group.position.set(shot.x, shot.y, 0);
    shot.group.rotation.z += dt * 4;
  }

  private landShot(hit: GridCandy | null): void {
    const shot = this.shot;
    if (!shot) return;
    const cell = this.findSnap(shot.x, shot.y, hit);
    this.scene.remove(shot.group);
    this.shot = null;
    if (!cell) {
      this.finishLose();
      return;
    }
    const group = createCandyMesh(shot.color);
    const p = cellPos(cell.col, cell.row);
    group.position.set(p.x, p.y, 0);
    group.scale.setScalar(0.2);
    this.scene.add(group);
    this.ensureRow(cell.row);
    this.grid[cell.row]![cell.col] = { col: cell.col, row: cell.row, color: shot.color, group };
    this.audio.stick();
    this.phase = "resolve";
    void this.resolveBoard(cell.col, cell.row);
  }

  private ensureRow(row: number): void {
    while (this.grid.length <= row) {
      const r = this.grid.length;
      this.grid.push(Array.from({ length: colsInRow(r) }, () => null));
    }
  }

  private findSnap(x: number, y: number, hit: GridCandy | null): { col: number; row: number } | null {
    const options: Array<{ col: number; row: number; d: number }> = [];
    const consider = (col: number, row: number) => {
      if (row < 0 || col < 0 || col >= colsInRow(row)) return;
      this.ensureRow(row);
      if (this.grid[row]![col]) return;
      const p = cellPos(col, row);
      options.push({ col, row, d: Math.hypot(p.x - x, p.y - y) });
    };
    if (hit) {
      for (const [c, r] of neighbors(hit.col, hit.row)) consider(c, r);
    }
    if (options.length === 0) {
      const maxRow = Math.max(this.grid.length + 1, 12);
      for (let r = 0; r < maxRow; r++) {
        for (let c = 0; c < colsInRow(r); c++) consider(c, r);
      }
    }
    options.sort((a, b) => a.d - b.d);
    const pick = options[0];
    return pick ? { col: pick.col, row: pick.row } : null;
  }

  private async resolveBoard(col: number, row: number): Promise<void> {
    const token = this.resolveToken;
    await this.wait(90);
    if (token !== this.resolveToken) return;
    const placed = this.grid[row]?.[col];
    if (placed) {
      placed.group.scale.setScalar(1);
    }

    const doomed = this.collectBurst(col, row);
    if (doomed.length) {
      this.hitstop = 0.08;
      this.shake = Math.min(1, 0.28 + doomed.length * 0.03);
      let gained = 0;
      for (let i = 0; i < doomed.length; i++) {
        if (token !== this.resolveToken) return;
        const candy = doomed[i]!;
        const live = this.grid[candy.row]?.[candy.col];
        if (!live) continue;
        this.grid[candy.row]![candy.col] = null;
        this.particles.burst(live.group.position.x, live.group.position.y, live.color < 6 ? live.color : 0, 12);
        this.scene.remove(live.group);
        this.audio.burst(i);
        gained += 80 + i * 12;
        await this.wait(42);
      }
      this.score += gained;
      this.bestBurst = Math.max(this.bestBurst, doomed.length);
      this.bumpBest();
      const mid = doomed[0]!;
      const mp = cellPos(mid.col, mid.row);
      this.floatAt(`+${gained}`, mp.x, mp.y, "score");
      if (doomed.length >= 6) this.floatAt(`一炮爆 ${doomed.length} 颗!`, mp.x, mp.y + 0.55, "combo");
      this.syncHud();
    }

    const dropped = this.detachLoose();
    if (dropped.length) {
      this.comboLive = 0;
      await this.simulateFalls(token);
    }

    if (token !== this.resolveToken) return;
    if (this.countCandies() === 0) {
      this.finishWin();
      return;
    }
    if (this.shots <= 0) {
      this.finishLose();
      return;
    }
    this.currentColor = this.nextColor;
    this.nextColor = this.rollColor();
    this.refreshLoadedCandies();
    if (this.muzzleCandy) this.muzzleCandy.visible = true;
    this.phase = "aim";
    this.updateAimVisual();
    this.syncHud();
  }

  private collectBurst(col: number, row: number): GridCandy[] {
    const start = this.grid[row]?.[col];
    if (!start) return [];
    const out: GridCandy[] = [];
    const seen = new Set<string>();

    const addBombArea = (bomb: GridCandy) => {
      for (const line of this.grid) {
        for (const cell of line) {
          if (!cell) continue;
          const key = `${cell.col},${cell.row}`;
          if (seen.has(key)) continue;
          const a = cellPos(cell.col, cell.row);
          const b = cellPos(bomb.col, bomb.row);
          if (Math.hypot(a.x - b.x, a.y - b.y) <= CANDY_R * 4.3) {
            seen.add(key);
            out.push(cell);
          }
        }
      }
    };

    if (start.color === BOMB) {
      addBombArea(start);
      return out;
    }

    let target = start.color;
    if (target === RAINBOW) target = this.rainbowTarget(col, row);
    if (target < 0) return [];

    const queue: Array<[number, number]> = [[col, row]];
    seen.add(`${col},${row}`);
    while (queue.length) {
      const [c, r] = queue.pop()!;
      const cell = this.grid[r]?.[c];
      if (!cell) continue;
      const match = cell.color === target || cell.color === RAINBOW;
      if (!match) continue;
      out.push(cell);
      for (const [nc, nr] of neighbors(c, r)) {
        const key = `${nc},${nr}`;
        if (seen.has(key)) continue;
        const n = this.grid[nr]?.[nc];
        if (!n) continue;
        if (n.color === target || n.color === RAINBOW || n.color === BOMB) {
          seen.add(key);
          queue.push([nc, nr]);
        }
      }
    }

    if (out.length < 3) return [];

    const bombs = out.filter((c) => c.color === BOMB);
    for (const bomb of bombs) addBombArea(bomb);
    for (const candy of [...out]) {
      for (const [nc, nr] of neighbors(candy.col, candy.row)) {
        const n = this.grid[nr]?.[nc];
        if (n?.color === BOMB) addBombArea(n);
      }
    }
    return out;
  }

  private rainbowTarget(col: number, row: number): number {
    const counts = new Map<number, number>();
    for (const [nc, nr] of neighbors(col, row)) {
      const n = this.grid[nr]?.[nc];
      if (!n || n.color >= 6) continue;
      counts.set(n.color, (counts.get(n.color) ?? 0) + 1);
    }
    let best = -1;
    let bestN = 0;
    for (const [color, n] of counts) {
      if (n > bestN) {
        best = color;
        bestN = n;
      }
    }
    return best;
  }

  private detachLoose(): GridCandy[] {
    const anchored = new Set<string>();
    const queue: Array<[number, number]> = [];
    const top = this.grid[0] ?? [];
    for (let c = 0; c < top.length; c++) {
      if (top[c]) {
        queue.push([c, 0]);
        anchored.add(`${c},0`);
      }
    }
    while (queue.length) {
      const [c, r] = queue.pop()!;
      for (const [nc, nr] of neighbors(c, r)) {
        const key = `${nc},${nr}`;
        if (anchored.has(key)) continue;
        if (!this.grid[nr]?.[nc]) continue;
        anchored.add(key);
        queue.push([nc, nr]);
      }
    }
    const dropped: GridCandy[] = [];
    for (let r = 0; r < this.grid.length; r++) {
      const row = this.grid[r]!;
      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (!cell) continue;
        if (anchored.has(`${c},${r}`)) continue;
        row[c] = null;
        dropped.push(cell);
        this.fallers.push({
          group: cell.group,
          x: cell.group.position.x,
          y: cell.group.position.y,
          vx: (Math.random() - 0.5) * 1.2,
          vy: -0.4,
          spin: (Math.random() - 0.5) * 4,
          color: cell.color,
          hits: 0,
        });
      }
    }
    return dropped;
  }

  private async simulateFalls(token: number): Promise<void> {
    const start = performance.now();
    let lastComboShown = 0;
    while (this.fallers.length && token === this.resolveToken) {
      await this.wait(16);
      if (this.comboLive >= 4 && this.comboLive - lastComboShown >= 4) {
        lastComboShown = this.comboLive;
        this.floatAt(`连撞 ${this.comboLive} 下!`, 0, -1.2, "combo");
      }
      if (performance.now() - start > 7000) {
        for (const f of [...this.fallers]) this.captureFaller(f);
      }
    }
    this.bestCombo = Math.max(this.bestCombo, this.comboLive);
    if (this.comboLive >= 8) this.floatAt(`连撞 ${this.comboLive} 下!`, 0, -0.6, "jackpot");
  }

  private stepFallers(dt: number): void {
    for (const f of this.fallers) {
      f.vy += GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.spin += f.vx * dt * 1.4;
      if (f.x < -WALL_X + CANDY_R) {
        f.x = -WALL_X + CANDY_R;
        f.vx = Math.abs(f.vx) * 0.72;
      } else if (f.x > WALL_X - CANDY_R) {
        f.x = WALL_X - CANDY_R;
        f.vx = -Math.abs(f.vx) * 0.72;
      }
      const cannonR = 0.62;
      const cdx = f.x - CANNON_X;
      const cdy = f.y - CANNON_Y;
      const cd = Math.hypot(cdx, cdy);
      if (cd > 0.0001 && cd < CANDY_R + cannonR && f.y > CANNON_Y - 0.15) {
        const nx = cdx / cd;
        const ny = cdy / cd;
        f.x += nx * (CANDY_R + cannonR - cd);
        f.y += ny * (CANDY_R + cannonR - cd);
        const vn = f.vx * nx + f.vy * ny;
        if (vn < 0) {
          f.vx -= 1.55 * vn * nx;
          f.vy -= 1.55 * vn * ny;
        }
      }
      for (const peg of this.stage.pegs) {
        const dx = f.x - peg.x;
        const dy = f.y - peg.y;
        const min = CANDY_R + 0.145;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001 && dist < min) {
          const nx = dx / dist;
          const ny = dy / dist;
          f.x += nx * (min - dist);
          f.y += ny * (min - dist);
          const vn = f.vx * nx + f.vy * ny;
          if (vn < 0) {
            f.vx -= 1.86 * vn * nx;
            f.vy -= 1.86 * vn * ny;
            f.vx += -ny * 0.35;
            peg.flash = 1;
            f.hits += 1;
            this.comboLive += 1;
            this.score += 10 + Math.min(20, this.comboLive);
            this.audio.peg(this.comboLive);
            this.bumpBest();
            this.syncHud();
          }
        }
      }
    }

    for (let i = 0; i < this.fallers.length; i++) {
      for (let j = i + 1; j < this.fallers.length; j++) {
        const a = this.fallers[i]!;
        const b = this.fallers[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CANDY_R * 2;
        if (dist > 0.0001 && dist < min) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (min - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const imp = -vn * 0.72;
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
          }
        }
      }
    }

    for (const f of this.fallers) {
      f.vx *= 0.999;
      f.group.position.set(f.x, f.y, 0);
      f.group.rotation.z = f.spin;
    }

    for (const f of [...this.fallers]) {
      if (f.y <= SLOT_CATCH_Y) this.captureFaller(f);
    }
  }

  private captureFaller(f: Faller): void {
    const idx = this.fallers.indexOf(f);
    if (idx < 0) return;
    this.fallers.splice(idx, 1);
    const slotI = slotIndexForX(f.x);
    const slot = this.stage.slots[slotI]!;
    slot.flash = 1;
    const mult = SLOT_MULT[slotI] ?? 1;
    const gained = (40 + f.hits * 8) * mult;
    this.score += gained;
    this.bumpBest();
    this.particles.sparks(slotCenterX(slotI), slot.group.position.y + 0.2, mult === 10);
    this.audio.land(mult);
    this.floatAt(`+${gained}`, slotCenterX(slotI), slot.group.position.y + 0.45, mult === 10 ? "jackpot" : "score");
    this.scene.remove(f.group);
    this.syncHud();
  }

  private countCandies(): number {
    let n = 0;
    for (const row of this.grid) for (const cell of row) if (cell) n += 1;
    return n;
  }

  private finishWin(): void {
    this.phase = "win";
    const bonus = this.shots * 50;
    this.score += bonus;
    this.bumpBest();
    this.audio.win();
    this.hud.showResult("win", this.score - this.levelScoreStart, this.bestBurst, this.bestCombo);
    this.syncHud();
  }

  private finishLose(): void {
    this.phase = "lose";
    this.audio.lose();
    this.hud.showResult("lose", this.score - this.levelScoreStart, this.bestBurst, this.bestCombo);
    this.syncHud();
  }

  private nextLevel(): void {
    this.hud.hideResult();
    this.loadLevel(this.level + 1, true);
    this.phase = "aim";
  }

  private replayLevel(): void {
    this.hud.hideResult();
    this.score = this.levelScoreStart;
    this.loadLevel(this.level, true);
    this.phase = "aim";
  }

  private restartRun(): void {
    this.hud.hideResult();
    this.loadLevel(0, false);
    this.phase = "aim";
  }

  private bumpBest(): void {
    if (this.score > this.best) {
      this.best = this.score;
      localStorage.setItem(BEST_KEY, String(this.best));
    }
  }

  private syncHud(): void {
    this.hud.setStats(this.level + 1, this.score, this.best, this.shots);
  }

  private floatAt(text: string, x: number, y: number, tone: "score" | "combo" | "jackpot"): void {
    const v = new THREE.Vector3(x, y, 0.3).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    const sx = (v.x * 0.5 + 0.5) * rect.width;
    const sy = (-v.y * 0.5 + 0.5) * rect.height;
    this.hud.float(text, sx, sy, tone);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    this.camera.aspect = w / h;
      const boardW = 9.15;
      const boardH = 16.6;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const distH = boardH / 2 / Math.tan(vFov / 2);
    const distW = boardW / 2 / (Math.tan(vFov / 2) * this.camera.aspect);
    const dist = Math.max(distH, distW) * 1.04;
    this.camera.position.set(0, -0.35, dist);
    this.camera.lookAt(0, -0.55, 0);
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const raw = Math.min(0.05, this.clock.getDelta());
    if (this.hitstop > 0) this.hitstop -= raw;
    this.accum += raw;
    const step = 1 / 60;
    let guard = 0;
    while (this.accum >= step && guard < 4) {
      const dt = this.hitstop > 0 ? step * 0.12 : step;
      if (this.phase === "fly") this.updateShot(dt);
      if (this.fallers.length) this.stepFallers(dt);
      this.particles.update(dt);
      updateStageFx(this.stage, dt);
      this.accum -= step;
      guard += 1;
    }

    const t = this.clock.elapsedTime;
    for (const row of this.grid) {
      for (const cell of row) {
        if (!cell) continue;
        cell.group.rotation.y = t * 0.35 + cell.col * 0.2;
        if (cell.group.scale.x < 1) {
          const s = Math.min(1, cell.group.scale.x + raw * 6);
          cell.group.scale.setScalar(s);
        }
      }
    }
    if (this.previewCandy) this.previewCandy.rotation.y = t * 0.6;
    if (this.muzzleCandy?.visible) this.muzzleCandy.rotation.y = t * 0.5;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - raw * 2.4);
      this.camera.position.x = (Math.random() - 0.5) * this.shake * 0.16;
      this.camera.position.y = -0.35 + (Math.random() - 0.5) * this.shake * 0.12;
    } else {
      this.camera.position.x = 0;
      this.camera.position.y = -0.35;
    }

    this.composer.render();
  };
}

declare global {
  interface Window {
    __candyBurst?: {
      ready: boolean;
      start: () => void;
      aim: (angle: number) => void;
      shoot: () => void;
      setCandy: (color: number) => void;
      candies: () => Array<{ col: number; row: number; color: number; x: number; y: number }>;
      state: () => {
        phase: Phase;
        score: number;
        shots: number;
        level: number;
        candies: number;
        falling: number;
        angle: number;
      };
    };
  }
}
