import {
  ACESFilmicToneMapping,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { aimPreview, BALL_R, HALF_H, HALF_W, POCKETS, type PoolBallState } from '../billiards/session';
import { BREEDS, type BreedCode } from '../pets/breeds';
import { furMaterial, loadPets } from '../pets/model';
import { Pet, type PetMotion } from '../pets/pet';
import { LACQUER, loadRacers, parkedPose, Racers } from '../racing/models';
import { Builder } from '../world/builder';
import { buildLot, homeYard } from '../world/buildings';
import { HOME_DOORS } from '../world/cottage';
import { HOME_SHAPES } from '../world/homes';
import { buildRoom, floorOf, type Room } from '../world/interior';
import { cityMaterial, SURFACE } from '../world/material';
import { nightLight } from '../world/night';
import { Porch } from '../world/porch';
import { Sky } from '../world/sky';
import { ownerBoard, signMesh } from '../world/signs';
import { SQUARE_DOORS } from '../world/styles';
import { rgb, type Lot } from '../world/types';
import { NAME_BOARD, yardOf } from '../world/yard';
import type { SceneTopicId } from './topics';

export interface OverlayConfig {
  tag: string;
  hook: string;
  cta: string;
}

interface ActiveScene {
  draw(t: number, progress: number, w: number, h: number): {
    labelTitle?: string;
    labelSub?: string;
    badge?: string;
  };
  dispose?(): void;
}

const FONT_HEAD = '"Be Vietnam Pro", system-ui, -apple-system, sans-serif';
const FONT_BODY = '"Be Vietnam Pro", system-ui, -apple-system, sans-serif';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const u = clamp01((x - a) / Math.max(1e-6, b - a));
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export class StudioStage {
  private readonly glCanvas: HTMLCanvasElement;
  private readonly outCanvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private renderer: WebGLRenderer | null = null;
  private active: ActiveScene | null = null;
  private activeTopic: SceneTopicId | null = null;
  private width = 720;
  private height = 1280;

  constructor(outCanvas: HTMLCanvasElement) {
    this.outCanvas = outCanvas;
    const context = outCanvas.getContext('2d');
    if (!context) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    this.ctx = context;
    this.glCanvas = document.createElement('canvas');
  }

  private ensureRenderer(w: number, h: number, tone: 'neutral' | 'aces') {
    this.glCanvas.width = w;
    this.glCanvas.height = h;
    if (!this.renderer) {
      this.renderer = new WebGLRenderer({
        canvas: this.glCanvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.setPixelRatio(1);
      this.glCanvas.addEventListener('webglcontextlost', e => e.preventDefault());
    }
    this.renderer.toneMapping = tone === 'aces' ? ACESFilmicToneMapping : NeutralToneMapping;
    this.renderer.setSize(w, h, false);
    return this.renderer;
  }

  async load(topic: SceneTopicId, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.outCanvas.width = width;
    this.outCanvas.height = height;
    if (this.active?.dispose) {
      this.active.dispose();
      this.active = null;
    }
    this.activeTopic = topic;
    try { await document.fonts.ready; } catch { /* ignore */ }

    if (topic === 'racing') this.active = await this.createRacingScene(width, height);
    else if (topic === 'house') this.active = await this.createHouseScene(width, height);
    else if (topic === 'pets') this.active = await this.createPetsScene(width, height);
    else this.active = this.createBilliardsScene();
  }

  drawFrame(t: number, progress: number, overlay: OverlayConfig) {
    if (!this.active || !this.activeTopic) return;
    const safeT = Math.max(0, t);
    const safeP = clamp01(progress);
    const info = this.active.draw(safeT, safeP, this.width, this.height);
    if (this.activeTopic !== 'billiards') {
      this.ctx.drawImage(this.glCanvas, 0, 0, this.width, this.height);
    }
    this.drawOverlay(this.width, this.height, safeP, info, overlay);
  }

  dispose() {
    if (this.active?.dispose) this.active.dispose();
    this.active = null;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }

  private async createRacingScene(w: number, h: number): Promise<ActiveScene> {
    const r = this.ensureRenderer(w, h, 'neutral');
    const scene = new Scene();
    const sky = new Sky(scene, r, 1024);
    sky.setTime(16.2 * 60);
    r.toneMappingExposure = 1.08;

    const camera = new PerspectiveCamera(42, w / h, 0.1, 1200);

    const floor = new Mesh(
      new CircleGeometry(48, 64).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#4f555d', roughness: 0.78, metalness: 0.08 }),
    );
    floor.receiveShadow = true;
    scene.add(floor);

    const innerPad = new Mesh(
      new CircleGeometry(4.4, 64).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#2b2826', roughness: 0.42, metalness: 0.25 }),
    );
    innerPad.position.y = 0.006;
    innerPad.receiveShadow = true;
    scene.add(innerPad);

    const goldRing = new Mesh(
      new RingGeometry(4.26, 4.46, 64).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#d8b164', roughness: 0.28, metalness: 0.75, emissive: '#6e4e18', emissiveIntensity: 0.35 }),
    );
    goldRing.position.y = 0.012;
    scene.add(goldRing);

    const key = new DirectionalLight('#fff4df', 2.4);
    key.position.set(7, 11, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -8;
    key.shadow.camera.right = key.shadow.camera.top = 8;
    scene.add(key, new HemisphereLight('#d8ecff', '#5f5244', 1.15));

    const pack = await loadRacers();
    const racers = new Racers(pack);
    scene.add(racers.object);

    const DISPLAY_NAMES: Record<string, string> = {
      kite: 'Kite Coupe',
      bao68: 'Bão 68 Roadster',
      dune: 'Dune Buggy',
      vela: 'Vela GT',
      saobang: 'Sao Băng',
      gt9: 'GT-9 Hyper',
      apex0: 'Apex-0 Super',
      bubble: 'Bubble EV',
    };
    const LOOKS = [
      { color: 0, rim: 0, wing: 2, decal: 1, charm: 0 },
      { color: 5, rim: 3, wing: 3, decal: 3, charm: 0 },
      { color: 3, rim: 2, wing: 2, decal: 4, charm: 0 },
      { color: 6, rim: 0, wing: 3, decal: 1, charm: 0 },
      { color: 11, rim: 1, wing: 0, decal: 2, charm: 1 },
      { color: 1, rim: 3, wing: 1, decal: 3, charm: 0 },
      { color: 7, rim: 2, wing: 2, decal: 5, charm: 0 },
      { color: 8, rim: 0, wing: 3, decal: 1, charm: 0 },
    ];
    const origin = new Vector3();

    return {
      draw(t, progress) {
        const carCount = pack.cars.length;
        const slotFloat = clamp01(progress) * carCount;
        const idx = Math.max(0, Math.min(carCount - 1, Math.floor(slotFloat)));
        const local = slotFloat - idx;
        const look = LOOKS[idx % LOOKS.length];
        const carMeta = pack.cars[idx];
        const pretty = DISPLAY_NAMES[carMeta.name.toLowerCase()] ?? carMeta.name.toUpperCase();
        const lacqName = LACQUER[look.color]?.[0] ?? '';

        const spin = -0.58 + local * 1.9 + t * 0.22;
        const wheelSpin = t * 1.8;
        const flap = 0.5 + 0.5 * Math.sin(t * 1.8);

        racers.draw([
          {
            ...parkedPose(idx, LACQUER[look.color][1], look.rim, look.wing, 0, 0.012, 0, spin),
            decal: look.decal,
            charm: look.charm,
            turned: [wheelSpin, wheelSpin, wheelSpin, wheelSpin],
            steer: Math.sin(local * Math.PI) * 0.26,
            brake: local > 0.72 ? 1 : 0,
            flap,
            hurt: [0, 0, 0, 0],
            level: 0,
          },
        ]);

        const away = lerp(10.8, 9.5, smooth(0, 0.5, local) * (1 - smooth(0.65, 1, local)));
        const pitch = lerp(0.28, 0.18, Math.sin(local * Math.PI));
        const yaw = Math.sin(t * 0.35) * 0.2;
        camera.position.set(
          Math.sin(yaw) * Math.cos(pitch) * away,
          0.72 + Math.sin(pitch) * away,
          Math.cos(yaw) * Math.cos(pitch) * away,
        );
        camera.lookAt(0, 0.58, 0);

        sky.update(origin, 18, t, 2);
        r.render(scene, camera);

        return {
          badge: `XE ${idx + 1}/${carCount} · MIỄN PHÍ 100%`,
          labelTitle: pretty,
          labelSub: `Sơn ${lacqName} · Sửa xe gara 0đ`,
        };
      },
      dispose() {
        racers.dispose();
        floor.geometry.dispose();
        innerPad.geometry.dispose();
        goldRing.geometry.dispose();
      },
    };
  }

  private async createHouseScene(w: number, h: number): Promise<ActiveScene> {
    const r = this.ensureRenderer(w, h, 'neutral');
    const scene = new Scene();
    const sky = new Sky(scene, r, 1024);
    sky.setTime(10.2 * 60);
    r.toneMappingExposure = 1.05;

    const camera = new PerspectiveCamera(46, w / h, 0.12, 1600);
    const material = await cityMaterial(2);
    const origin = new Vector3();

    const lawnB = new Builder();
    lawnB.face([[-80, 0, 80], [80, 0, 80], [80, 0, -80], [-80, 0, -80]], SURFACE.grass, rgb(0xddecd0));
    const lawnMesh = new Mesh(lawnB.build(), material);
    lawnMesh.receiveShadow = true;
    scene.add(lawnMesh);

    const extGroup = new Group();
    const level = 6;
    const shape = HOME_SHAPES[level - 1];
    const hw = 9;
    const hd = 8 + shape.back;
    const bounds = { x0: -hw / 2 - 1.8, x1: hw / 2 + 5.8, z0: -hd / 2 - 6.0, z1: hd / 2 + 5.5 };
    const lot = {
      number: '12',
      street: 'Ngõ Hoa Sữa',
      name: null,
      bounds,
      building: {
        style: 'cottage',
        footprint: { x0: -hw / 2, x1: hw / 2, z0: -hd / 2, z1: hd / 2 },
        floors: shape.floors,
        seed: 3 * 7919,
        facing: 1,
        level,
        wall: 0,
        roof: 0,
        door: 0,
        fence: 0,
        target: 0,
        build: 0,
        owner: 'REALM',
        house: 0,
        open: true,
      },
    } as unknown as Lot;

    const built = buildLot(lot, true);
    const extMesh = new Mesh(built.build(), material);
    extMesh.castShadow = true;
    extMesh.receiveShadow = true;
    extMesh.position.y = 0.02;
    if (built.boards.length) extMesh.add(signMesh(built.boards));

    const board = ownerBoard('REALM Villa', 'Số 12 · Ngõ Hoa Sữa', NAME_BOARD.wide, NAME_BOARD.high);
    board.position.set(-hw / 2 + 0.6, NAME_BOARD.y, yardOf(lot).front - 0.08 + NAME_BOARD.out);
    extMesh.add(board);

    const yardMesh = new Mesh(homeYard(lot).build(), material);
    yardMesh.receiveShadow = true;
    yardMesh.position.y = 0.02;

    const porch = new Porch(0, hd / 2, 1, HOME_DOORS[0], material, 0, SQUARE_DOORS.includes(0));
    porch.object.position.y = 0.02;

    extGroup.add(extMesh, yardMesh, porch.object);
    scene.add(extGroup);

    const intGroup = new Group();
    intGroup.visible = false;
    const room: Room = {
      x0: -4.5,
      z0: -9.8,
      x1: 4.5,
      z1: 3.7,
      style: 'cottage',
      name: 'Tầng 2 · Biệt thự 4 tầng',
      job: null,
      height: 3.1,
      front: 1,
      doorX: 0,
      floor: 1,
      floors: 4,
      level: 6,
      build: 0,
      house: 0,
      floorStyle: 0,
      roomColor: 0,
      items: [
        ['sofa', -2.9, -1.6, 1],
        ['coffeetable', -1.6, -1.6, 0],
        ['armchair', -0.4, -1.6, 3],
        ['piano', -3.3, -6.5, 1],
        ['bookcase', -3.8, -8.7, 0],
        ['firtree', 3.4, 2.2, 0],
      ],
      stations: [],
      solids: [],
      partitions: [],
      doorways: [],
    };
    const roomParts = buildRoom(room);
    const shellMesh = new Mesh(roomParts.shell.build(), material);
    const furnMesh = new Mesh(roomParts.furniture.build(), material);
    shellMesh.receiveShadow = true;
    furnMesh.castShadow = furnMesh.receiveShadow = true;
    intGroup.add(shellMesh, furnMesh);
    scene.add(intGroup);

    const intKey = new DirectionalLight('#fff4df', 1.8);
    intKey.position.set(-2, floorOf(room) + 8, 5);
    intKey.visible = false;
    const intFill = new HemisphereLight('#fff8eb', '#ccb9a2', 1.5);
    intFill.visible = false;
    scene.add(intKey, intFill);

    const Y = floorOf(room);
    let lastT = 0;

    return {
      draw(t, progress) {
        const dt = Math.max(0.001, Math.min(0.1, t - lastT || 1 / 30));
        lastT = t;

        const isInterior = progress >= 0.66;
        extGroup.visible = !isInterior;
        lawnMesh.visible = !isInterior;
        intGroup.visible = isInterior;
        intKey.visible = isInterior;
        intFill.visible = isInterior;
        nightLight.indoors.value = isInterior ? 1 : 0;
        nightLight.roomLamp.value = 1;

        if (!isInterior) {
          scene.background = null;
          if (progress < 0.40) {
            const u = smooth(0, 0.40, progress);
            porch.open = false;
            porch.update(dt);
            const yaw = lerp(-0.55, 0.46, u);
            const dist = lerp(32, 26, u);
            const cy = lerp(12.5, 8.2, u);
            camera.position.set(Math.sin(yaw) * dist, cy, Math.cos(yaw) * dist + 2.5);
            camera.lookAt(0, 5.8, 0.5);
            sky.update(origin, 30, t, 2);
            r.render(scene, camera);
            return {
              badge: 'KIẾN TRÚC 3D · 4 TẦNG',
              labelTitle: 'Nhà hiện đại 4 tầng',
              labelSub: 'Ngoại thất & nội thất khớp từng tầng',
            };
          } else {
            const u = smooth(0.40, 0.66, progress);
            porch.open = u > 0.20;
            porch.update(dt);
            const yaw = lerp(0.46, -0.18, u);
            const dist = lerp(14.5, 6.4, u);
            camera.position.set(Math.sin(yaw) * dist, lerp(3.4, 1.9, u), hd / 2 + Math.cos(yaw) * dist);
            camera.lookAt(0, 1.55, hd / 2);
            sky.update(origin, 26, t, 2);
            r.render(scene, camera);
            return {
              badge: 'CỬA MỚI · ĐÓNG / MỞ CHỦ ĐỘNG',
              labelTitle: 'Bản lề đồng nguyên khối',
              labelSub: porch.open ? 'Cửa mở mượt — không tự mở bừa' : 'Cửa đóng kín khít mặt tiền',
            };
          }
        } else {
          scene.background = new Color('#efe6d8');
          const u = smooth(0.66, 1.0, progress);
          camera.position.set(
            lerp(-2.9, -0.7, u),
            Y + lerp(1.98, 1.68, u),
            lerp(3.2, 0.2, u),
          );
          camera.lookAt(1.65, Y + lerp(1.42, 1.25, u), -4.5);
          r.render(scene, camera);
          return {
            badge: 'NỘI THẤT · TẦNG 2 / 4',
            labelTitle: 'Cầu thang 2 chiều 3.1m',
            labelSub: 'Lên xuống liền mạch, dầm gỗ & tay vịn đồng',
          };
        }
      },
      dispose() {
        nightLight.indoors.value = 0;
        porch.dispose();
        extMesh.geometry.dispose();
        yardMesh.geometry.dispose();
        shellMesh.geometry.dispose();
        furnMesh.geometry.dispose();
        lawnMesh.geometry.dispose();
      },
    };
  }

  private async createPetsScene(w: number, h: number): Promise<ActiveScene> {
    const r = this.ensureRenderer(w, h, 'aces');
    const scene = new Scene();
    scene.background = new Color('#cde4db');
    r.toneMappingExposure = 1.08;

    const camera = new PerspectiveCamera(36, w / h, 0.05, 80);

    const sun = new DirectionalLight('#fff2dd', 2.8);
    sun.position.set(5, 8, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -6;
    sun.shadow.camera.right = sun.shadow.camera.top = 6;
    scene.add(sun, new HemisphereLight('#eef8ff', '#9cb88d', 1.45));

    const lawn = new Mesh(
      new PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#b5d19d', roughness: 0.96 }),
    );
    lawn.receiveShadow = true;
    scene.add(lawn);

    const path = new Mesh(
      new CircleGeometry(4.8, 64).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: '#d8e3bf', roughness: 0.9 }),
    );
    path.position.y = 0.005;
    path.receiveShadow = true;
    scene.add(path);

    const PET_NAMES: Record<BreedCode, string> = {
      corgi: 'Corgi Chân Ngắn',
      shiba: 'Shiba Inu',
      golden: 'Golden Retriever',
      poodle: 'Poodle Xù',
      husky: 'Husky Ngáo',
      british: 'Mèo Anh Lông Ngắn',
      tabby: 'Mèo Mướp',
      persian: 'Mèo Ba Tư',
      parrot: 'Vẹt Đuôi Dài',
      rabbit: 'Thỏ Bông',
    };

    const models = await loadPets();
    const coat = furMaterial();
    const list = [...BREEDS];
    const MOTIONS: PetMotion[] = ['wag', 'greet', 'play', 'walk', 'wag', 'sit', 'play', 'groom', 'fly', 'greet'];

    const pets = list.map((breed, i) => {
      const p = new Pet(breed, models.get(breed)!, coat);
      const row = Math.floor(i / 5);
      const col = i % 5;
      const x = (col - 2) * 0.72;
      const z = row === 0 ? -0.82 : 0.78;
      p.motion = MOTIONS[i] ?? 'wag';
      p.object.position.set(x, 0, z);
      p.object.rotation.y = (2 - col) * 0.2;
      scene.add(p.object);
      return { pet: p, breed, x, z, baseYaw: p.object.rotation.y };
    });

    for (let k = 0; k < 40; k++) for (const item of pets) item.pet.update(1 / 30, 0);

    let lastT = 0;
    return {
      draw(t, progress) {
        const dt = Math.max(0.001, Math.min(0.1, t - lastT || 1 / 30));
        lastT = t;

        for (const item of pets) {
          item.pet.update(dt, item.pet.motion === 'walk' ? 0.5 : 0);
          if (item.breed === 'parrot') item.pet.object.position.y = 0.78 + Math.sin(t * 3.4) * 0.08;
          item.pet.object.rotation.y = item.baseYaw + Math.sin(t * 0.9 + item.pet.seed) * 0.16;
        }

        if (progress < 0.22) {
          const u = smooth(0, 0.22, progress);
          camera.position.set(lerp(-0.5, 0.5, u), lerp(2.85, 2.35, u), lerp(8.3, 7.6, u));
          camera.lookAt(0, 0.34, 0.05);
          r.render(scene, camera);
          return {
            badge: '10 GIỐNG THÚ CƯNG 3D',
            labelTitle: 'Đủ chó, mèo, vẹt & thỏ',
            labelSub: 'Nhận nuôi & dắt dạo khắp công viên',
          };
        } else {
          const p2 = clamp01((progress - 0.22) / 0.78);
          const idx = Math.max(0, Math.min(pets.length - 1, Math.floor(p2 * pets.length)));
          const target = pets[idx];
          const prev = pets[Math.max(0, idx - 1)];
          const blend = smooth(0, 0.28, p2 * pets.length - idx);
          const fx = lerp(prev.x, target.x, blend);
          const fz = lerp(prev.z, target.z, blend);
          const hOff = target.breed === 'parrot' ? 0.86 : Math.max(0.22, target.pet.tall * 0.55);
          const camZ = target.z < 0 ? fz + 1.48 : fz + 2.05;
          camera.position.set(fx + Math.sin(t * 0.7) * 0.22, hOff + 0.44, camZ);
          camera.lookAt(fx, hOff, fz);
          r.render(scene, camera);
          return {
            badge: `BÉ ${idx + 1}/${pets.length} · TRUNG TÂM THÚ CƯNG`,
            labelTitle: PET_NAMES[target.breed],
            labelSub: 'Cho ăn, vuốt ve & đi dạo mỗi ngày',
          };
        }
      },
      dispose() {
        for (const item of pets) item.pet.dispose();
        lawn.geometry.dispose();
        path.geometry.dispose();
      },
    };
  }

  private createBilliardsScene(): ActiveScene {
    const ctx = this.ctx;
    const BALL_COLORS: Record<number, { color: string; stripe?: boolean }> = {
      0: { color: '#fcfaf2' }, 1: { color: '#f3c133' }, 2: { color: '#2764b5' }, 3: { color: '#d43c32' },
      4: { color: '#6b3e96' }, 5: { color: '#e8732a' }, 6: { color: '#247a4f' }, 7: { color: '#7c2832' },
      8: { color: '#1b1a1c' }, 9: { color: '#f3c133', stripe: true }, 10: { color: '#2764b5', stripe: true },
      11: { color: '#d43c32', stripe: true }, 12: { color: '#6b3e96', stripe: true }, 13: { color: '#e8732a', stripe: true },
      14: { color: '#247a4f', stripe: true }, 15: { color: '#7c2832', stripe: true },
    };
    interface SimBall { id: number; x: number; z: number; vx: number; vz: number; sunk: number; sinkAnim: number }
    interface Spark { x: number; z: number; vx: number; vz: number; life: number; color: string }

    const rackBalls = (): SimBall[] => {
      const out: SimBall[] = [{ id: 0, x: -HALF_W * 0.56, z: 0, vx: 0, vz: 0, sunk: 0, sinkAnim: 0 }];
      const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
      const startX = HALF_W * 0.44, dx = BALL_R * Math.sqrt(3) * 1.03, dz = BALL_R * 2.04;
      let k = 0;
      for (let row = 0; row < 5; row++) for (let col = 0; col <= row; col++) {
        out.push({ id: order[k++], x: startX + row * dx, z: (col - row / 2) * dz, vx: 0, vz: 0, sunk: 0, sinkAnim: 0 });
      }
      return out;
    };

    let balls = rackBalls(), sparks: Spark[] = [], simTime = 0, lastCallT = -1;
    let noteText = 'Đang ngắm cú phá bi…', pottedCount = 0, activeCueAngle = 0, activePullback = 0, showCue = true;
    let phase: 'aim_break' | 'roll_break' | 'aim_shot2' | 'roll_shot2' | 'aim_shot3' | 'roll_shot3' = 'aim_break';
    let phaseTimer = 0;

    const pickBestTargetAngle = () => {
      const cue = balls.find(b => b.id === 0 && !b.sunk);
      if (!cue) return 0;
      let bestAngle = 0, bestScore = -1e9;
      for (const target of balls) {
        if (target.id === 0 || target.id === 8 || target.sunk) continue;
        for (const [px, pz] of POCKETS) {
          const pdx = px - target.x, pdz = pz - target.z, pdist = Math.hypot(pdx, pdz);
          if (pdist < 0.05) continue;
          const gx = target.x - (pdx / pdist) * (BALL_R * 2), gz = target.z - (pdz / pdist) * (BALL_R * 2);
          const cdx = gx - cue.x, cdz = gz - cue.z, cdist = Math.hypot(cdx, cdz);
          if (cdist < 0.06) continue;
          const align = (cdx / cdist) * (pdx / pdist) + (cdz / cdist) * (pdz / pdist);
          if (align > 0.35) {
            const score = align * 3 - pdist * 0.8 - cdist * 0.3;
            if (score > bestScore) { bestScore = score; bestAngle = Math.atan2(cdz, cdx); }
          }
        }
      }
      return bestAngle;
    };

    const stepPhysics = (dt: number) => {
      const sub = 6, h = dt / sub;
      for (let s = 0; s < sub; s++) {
        for (const b of balls) {
          if (b.sunk) { b.sinkAnim = Math.min(1, b.sinkAnim + h * 4); continue; }
          b.x += b.vx * h; b.z += b.vz * h;
          const damp = Math.exp(-h * 1.15);
          b.vx *= damp; b.vz *= damp;
          if (Math.hypot(b.vx, b.vz) < 0.015) { b.vx = 0; b.vz = 0; }
        }
        for (let i = 0; i < balls.length; i++) {
          const a = balls[i]; if (a.sunk) continue;
          for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j]; if (b.sunk) continue;
            const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), minD = BALL_R * 2;
            if (d > 1e-6 && d < minD) {
              const nx = dx / d, nz = dz / d, pen = (minD - d) * 0.5;
              a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
              const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
              if (rel > 0) {
                const imp = rel * 0.96;
                a.vx -= imp * nx; a.vz -= imp * nz; b.vx += imp * nx; b.vz += imp * nz;
                if (imp > 0.7 && sparks.length < 40) sparks.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, vx: -nz * 0.5, vz: nx * 0.5, life: 0.4, color: '#fff3c4' });
              }
            }
          }
        }
        for (const b of balls) {
          if (b.sunk) continue;
          let hit = false;
          for (const [px, pz, pr] of POCKETS) {
            if (Math.hypot(b.x - px, b.z - pz) < pr) {
              if (b.id === 0) { b.x = -HALF_W * 0.45; b.z = 0; b.vx = 0; b.vz = 0; }
              else {
                b.sunk = 1; b.vx = 0; b.vz = 0; b.x = px; b.z = pz; pottedCount++;
                noteText = `Vào lỗ bi #${b.id}! (${pottedCount} bi)`;
                for (let k = 0; k < 10; k++) {
                  const ang = (k / 10) * Math.PI * 2;
                  sparks.push({ x: px, z: pz, vx: Math.cos(ang) * 0.65, vz: Math.sin(ang) * 0.65, life: 0.65, color: '#f3cf75' });
                }
              }
              hit = true; break;
            }
          }
          if (hit) continue;
          if (b.x < -HALF_W + BALL_R) { b.x = -HALF_W + BALL_R; b.vx = Math.abs(b.vx) * 0.86; }
          if (b.x > HALF_W - BALL_R) { b.x = HALF_W - BALL_R; b.vx = -Math.abs(b.vx) * 0.86; }
          if (b.z < -HALF_H + BALL_R) { b.z = -HALF_H + BALL_R; b.vz = Math.abs(b.vz) * 0.86; }
          if (b.z > HALF_H - BALL_R) { b.z = HALF_H - BALL_R; b.vz = -Math.abs(b.vz) * 0.86; }
        }
      }
      for (const sp of sparks) { sp.x += sp.vx * dt; sp.z += sp.vz * dt; sp.life -= dt; }
      sparks = sparks.filter(sp => sp.life > 0);
    };

    const advanceTo = (targetT: number) => {
      if (targetT < lastCallT) {
        balls = rackBalls(); sparks = []; simTime = 0; pottedCount = 0; phase = 'aim_break'; phaseTimer = 0; noteText = 'Đang ngắm cú phá bi…';
      }
      const step = 1 / 60;
      while (simTime + 1e-6 < targetT) {
        const dt = Math.min(step, targetT - simTime);
        simTime += dt; phaseTimer += dt;
        const cue = balls[0];
        const moving = balls.some(b => !b.sunk && Math.hypot(b.vx, b.vz) > 0.04);
        if (phase === 'aim_break') {
          showCue = true; activeCueAngle = 0.012 * Math.sin(phaseTimer * 3.5); activePullback = smooth(0.3, 1.35, phaseTimer) * 0.34; noteText = 'Cú phá bi mở màn!';
          if (phaseTimer >= 1.55) { cue.vx = Math.cos(0.024) * 5.25; cue.vz = Math.sin(0.024) * 5.25; activePullback = 0; showCue = false; phase = 'roll_break'; phaseTimer = 0; }
        } else if (phase === 'roll_break') {
          stepPhysics(dt);
          if ((!moving && phaseTimer > 0.8) || phaseTimer > 3.6) { phase = 'aim_shot2'; phaseTimer = 0; activeCueAngle = pickBestTargetAngle(); }
        } else if (phase === 'aim_shot2') {
          showCue = true; activePullback = smooth(0.25, 1.05, phaseTimer) * 0.28; noteText = 'Ngắm góc & dứt điểm!';
          if (phaseTimer >= 1.2) { cue.vx = Math.cos(activeCueAngle) * 3.35; cue.vz = Math.sin(activeCueAngle) * 3.35; activePullback = 0; showCue = false; phase = 'roll_shot2'; phaseTimer = 0; }
        } else if (phase === 'roll_shot2') {
          stepPhysics(dt);
          if ((!moving && phaseTimer > 0.8) || phaseTimer > 3.0) { phase = 'aim_shot3'; phaseTimer = 0; activeCueAngle = pickBestTargetAngle(); }
        } else if (phase === 'aim_shot3') {
          showCue = true; activePullback = smooth(0.25, 0.95, phaseTimer) * 0.26; noteText = 'Combo chuẩn xác!';
          if (phaseTimer >= 1.1) { cue.vx = Math.cos(activeCueAngle) * 3.05; cue.vz = Math.sin(activeCueAngle) * 3.05; activePullback = 0; showCue = false; phase = 'roll_shot3'; phaseTimer = 0; }
        } else {
          stepPhysics(dt);
          if (!moving && phaseTimer > 2.2) { phase = 'aim_shot2'; phaseTimer = 0; activeCueAngle = pickBestTargetAngle(); }
        }
      }
      lastCallT = targetT;
    };

    return {
      draw(t, _progress, w, h) {
        advanceTo(t);
        const s = w / 1080;
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 60 * s, w * 0.5, h * 0.5, h * 0.65);
        bg.addColorStop(0, '#2a4d47'); bg.addColorStop(0.58, '#172b28'); bg.addColorStop(1, '#0e1716');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

        const glow = ctx.createRadialGradient(w * 0.5, h * 0.51, 80 * s, w * 0.5, h * 0.51, w * 0.62);
        glow.addColorStop(0, 'rgba(235, 198, 120, 0.14)'); glow.addColorStop(1, 'rgba(235, 198, 120, 0)');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

        const tableH = Math.min(h * 0.53, 1020 * s);
        const scale = tableH / (HALF_W * 2);
        const tableW = HALF_H * 2 * scale;
        const cx = w * 0.5, cy = h * 0.505, rail = Math.round(scale * 0.14);
        const toScreen = (bx: number, bz: number): [number, number] => [cx + bz * scale, cy + bx * scale];

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.58)'; ctx.shadowBlur = 46 * s; ctx.shadowOffsetY = 24 * s;
        ctx.fillStyle = '#472c1e';
        roundRect(ctx, cx - tableW / 2 - rail, cy - tableH / 2 - rail, tableW + rail * 2, tableH + rail * 2, 42 * s);
        ctx.fill();
        ctx.restore();

        const fg = ctx.createLinearGradient(cx - tableW / 2 - rail, cy - tableH / 2, cx + tableW / 2 + rail, cy + tableH / 2);
        fg.addColorStop(0, '#6c442c'); fg.addColorStop(0.5, '#46291a'); fg.addColorStop(1, '#2f1a10');
        ctx.fillStyle = fg;
        roundRect(ctx, cx - tableW / 2 - rail, cy - tableH / 2 - rail, tableW + rail * 2, tableH + rail * 2, 42 * s);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220,185,110,0.52)'; ctx.lineWidth = 3 * s;
        roundRect(ctx, cx - tableW / 2 - rail + 4 * s, cy - tableH / 2 - rail + 4 * s, tableW + rail * 2 - 8 * s, tableH + rail * 2 - 8 * s, 38 * s);
        ctx.stroke();

        ctx.fillStyle = '#d7b264';
        for (const [px, pz] of POCKETS) {
          const [sx, sy] = toScreen(px, pz);
          ctx.beginPath(); ctx.arc(sx, sy, BALL_R * scale * 2.55, 0, Math.PI * 2); ctx.fill();
        }
        const felt = ctx.createRadialGradient(cx, cy, 40 * s, cx, cy, tableH * 0.65);
        felt.addColorStop(0, '#227c5e'); felt.addColorStop(0.7, '#195f48'); felt.addColorStop(1, '#104333');
        ctx.fillStyle = felt;
        roundRect(ctx, cx - tableW / 2, cy - tableH / 2, tableW, tableH, 16 * s);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,250,235,0.22)'; ctx.lineWidth = 2 * s;
        const [, hy] = toScreen(-HALF_W * 0.56, 0);
        ctx.beginPath(); ctx.moveTo(cx - tableW / 2 + 12 * s, hy); ctx.lineTo(cx + tableW / 2 - 12 * s, hy); ctx.stroke();
        const [fx, fy] = toScreen(HALF_W * 0.44, 0);
        ctx.fillStyle = 'rgba(255,250,235,0.35)'; ctx.beginPath(); ctx.arc(fx, fy, 6 * s, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = '#e7cfa0';
        for (let i = -3; i <= 3; i++) {
          if (i === 0) continue;
          const [, sy] = toScreen(i * (HALF_W / 4), 0);
          for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + side * (tableW / 2 + rail * 0.52), sy, 4.5 * s, 0, Math.PI * 2); ctx.fill(); }
        }
        for (const [px, pz, pr] of POCKETS) {
          const [sx, sy] = toScreen(px, pz);
          ctx.fillStyle = '#090b0b'; ctx.beginPath(); ctx.arc(sx, sy, pr * scale * 0.92, 0, Math.PI * 2); ctx.fill();
        }

        if (showCue) {
          const stateList: PoolBallState[] = balls.map(b => [b.id, b.x, b.z, b.sunk]);
          const preview = aimPreview(stateList, activeCueAngle, () => true);
          const [csx, csy] = toScreen(balls[0].x, balls[0].z);
          const [gsx, gsy] = toScreen(preview.gx, preview.gz);
          ctx.save();
          ctx.setLineDash([12 * s, 10 * s]); ctx.strokeStyle = 'rgba(255,244,205,0.78)'; ctx.lineWidth = 3.5 * s;
          ctx.beginPath(); ctx.moveTo(csx, csy); ctx.lineTo(gsx, gsy); ctx.stroke(); ctx.setLineDash([]);
          ctx.strokeStyle = 'rgba(244,211,140,0.85)'; ctx.lineWidth = 3 * s;
          ctx.beginPath(); ctx.arc(gsx, gsy, BALL_R * scale, 0, Math.PI * 2); ctx.stroke();
          if (preview.hitId >= 0) {
            const [ex, ey] = toScreen(preview.gx + preview.ox * 0.42, preview.gz + preview.oz * 0.42);
            ctx.strokeStyle = 'rgba(244,211,140,0.9)'; ctx.lineWidth = 4 * s;
            ctx.beginPath(); ctx.moveTo(gsx, gsy); ctx.lineTo(ex, ey); ctx.stroke();
          }
          ctx.restore();
        }

        const br = BALL_R * scale;
        for (const b of balls) {
          if (b.sunk && b.sinkAnim >= 1) continue;
          const [sx, sy] = toScreen(b.x, b.z);
          const drawR = b.sunk ? br * (1 - b.sinkAnim * 0.65) : br;
          const spec = BALL_COLORS[b.id] ?? { color: '#fcfaf2' };
          ctx.save();
          ctx.globalAlpha = b.sunk ? 1 - b.sinkAnim : 1;
          ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(sx + 4 * s, sy + 6 * s, drawR * 0.98, drawR * 0.85, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(sx, sy, drawR, 0, Math.PI * 2); ctx.fillStyle = spec.stripe ? '#fbf8f0' : spec.color; ctx.fill();
          if (spec.stripe) {
            ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, drawR, 0, Math.PI * 2); ctx.clip();
            ctx.fillStyle = spec.color; ctx.fillRect(sx - drawR, sy - drawR * 0.52, drawR * 2, drawR * 1.04); ctx.restore();
          }
          if (b.id > 0) {
            ctx.fillStyle = '#fdfaf2'; ctx.beginPath(); ctx.arc(sx, sy, drawR * 0.44, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#1d1916'; ctx.font = `800 ${Math.max(8, Math.round(drawR * 0.54))}px ${FONT_BODY}`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(b.id), sx, sy + 1 * s);
          }
          const gl = ctx.createRadialGradient(sx - drawR * 0.34, sy - drawR * 0.34, 1, sx, sy, drawR);
          gl.addColorStop(0, 'rgba(255,255,255,0.62)'); gl.addColorStop(0.35, 'rgba(255,255,255,0.08)'); gl.addColorStop(1, 'rgba(0,0,0,0.22)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, drawR, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        for (const sp of sparks) {
          const [sx, sy] = toScreen(sp.x, sp.z);
          ctx.fillStyle = sp.color; ctx.globalAlpha = Math.max(0, sp.life * 1.4);
          ctx.beginPath(); ctx.arc(sx, sy, (4 + sp.life * 6) * s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;

        if (showCue) {
          const [csx, csy] = toScreen(balls[0].x, balls[0].z);
          const dirX = Math.sin(activeCueAngle), dirY = Math.cos(activeCueAngle);
          const tipDist = br + 12 * s + activePullback * scale, buttDist = tipDist + 210 * s;
          ctx.save(); ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 14 * s;
          ctx.beginPath(); ctx.moveTo(csx - dirX * tipDist + 5 * s, csy - dirY * tipDist + 8 * s); ctx.lineTo(csx - dirX * buttDist + 5 * s, csy - dirY * buttDist + 8 * s); ctx.stroke();
          const stickGrad = ctx.createLinearGradient(csx - dirX * tipDist, csy - dirY * tipDist, csx - dirX * buttDist, csy - dirY * buttDist);
          stickGrad.addColorStop(0, '#f3e3c2'); stickGrad.addColorStop(0.55, '#c48f58'); stickGrad.addColorStop(1, '#3b2416');
          ctx.strokeStyle = stickGrad; ctx.lineWidth = 11 * s;
          ctx.beginPath(); ctx.moveTo(csx - dirX * tipDist, csy - dirY * tipDist); ctx.lineTo(csx - dirX * buttDist, csy - dirY * buttDist); ctx.stroke();
          ctx.strokeStyle = '#3a8ad9'; ctx.lineWidth = 10 * s;
          ctx.beginPath(); ctx.moveTo(csx - dirX * tipDist, csy - dirY * tipDist); ctx.lineTo(csx - dirX * (tipDist + 9 * s), csy - dirY * (tipDist + 9 * s)); ctx.stroke();
          ctx.restore();
        }

        return {
          badge: 'CLB BI-A 4 TẦNG · 13 BÀN 8-BI',
          labelTitle: noteText,
          labelSub: 'Chơi online cùng bạn hoặc đấu máy 3 mức',
        };
      },
    };
  }

  private drawOverlay(
    w: number,
    h: number,
    progress: number,
    info: { badge?: string; labelTitle?: string; labelSub?: string },
    cfg: OverlayConfig,
  ) {
    const ctx = this.ctx;
    const s = w / 1080;

    const topVig = ctx.createLinearGradient(0, 0, 0, h * 0.25);
    topVig.addColorStop(0, 'rgba(20, 15, 11, 0.62)');
    topVig.addColorStop(1, 'rgba(20, 15, 11, 0)');
    ctx.fillStyle = topVig;
    ctx.fillRect(0, 0, w, h * 0.25);

    const botVig = ctx.createLinearGradient(0, h * 0.72, 0, h);
    botVig.addColorStop(0, 'rgba(20, 15, 11, 0)');
    botVig.addColorStop(1, 'rgba(20, 15, 11, 0.72)');
    ctx.fillStyle = botVig;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    ctx.font = `700 ${Math.round(30 * s)}px ${FONT_BODY}`;
    const tagText = cfg.tag.toUpperCase();
    const tagW = ctx.measureText(tagText).width + 54 * s;
    const tagH = 54 * s;
    const tagX = (w - tagW) / 2;
    const tagY = 128 * s;
    ctx.fillStyle = 'rgba(252, 249, 242, 0.94)';
    roundRect(ctx, tagX, tagY, tagW, tagH, 27 * s);
    ctx.fill();
    ctx.strokeStyle = '#d4ad63';
    ctx.lineWidth = 2.5 * s;
    ctx.stroke();
    ctx.fillStyle = '#6c4d19';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, w / 2, tagY + tagH / 2 + 1 * s);

    const hookLines = cfg.hook.split('\n');
    ctx.font = `800 ${Math.round(58 * s)}px ${FONT_HEAD}`;
    const lineH = 68 * s;
    let hy = tagY + tagH + 58 * s;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const line of hookLines) {
      ctx.lineWidth = 10 * s;
      ctx.strokeStyle = 'rgba(20, 15, 11, 0.72)';
      ctx.lineJoin = 'round';
      ctx.strokeText(line, w / 2, hy);
      ctx.fillStyle = '#fffdf9';
      ctx.fillText(line, w / 2, hy);
      hy += lineH;
    }

    const cardW = Math.min(w - 110 * s, 900 * s);
    const cardH = 148 * s;
    const cardX = (w - cardW) / 2;
    const cardY = h - (progress > 0.80 ? 390 : 300) * s;

    ctx.save();
    ctx.shadowColor = 'rgba(18, 12, 8, 0.32)';
    ctx.shadowBlur = 24 * s;
    ctx.shadowOffsetY = 8 * s;
    ctx.fillStyle = 'rgba(252, 249, 242, 0.92)';
    roundRect(ctx, cardX, cardY, cardW, cardH, 28 * s);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(212, 173, 99, 0.78)';
    ctx.lineWidth = 2.5 * s;
    roundRect(ctx, cardX, cardY, cardW, cardH, 28 * s);
    ctx.stroke();

    if (info.badge) {
      ctx.font = `700 ${Math.round(24 * s)}px ${FONT_BODY}`;
      ctx.fillStyle = '#8f6a29';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(info.badge, cardX + 34 * s, cardY + 38 * s);
    }
    if (info.labelTitle) {
      ctx.font = `800 ${Math.round(42 * s)}px ${FONT_HEAD}`;
      ctx.fillStyle = '#2d231a';
      ctx.fillText(info.labelTitle, cardX + 34 * s, cardY + 84 * s);
    }
    if (info.labelSub) {
      ctx.font = `600 ${Math.round(26 * s)}px ${FONT_BODY}`;
      ctx.fillStyle = '#625243';
      ctx.fillText(info.labelSub, cardX + 34 * s, cardY + 122 * s);
    }

    if (progress > 0.80) {
      const enter = smooth(0.80, 0.85, progress);
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.font = `800 ${Math.round(36 * s)}px ${FONT_BODY}`;
      const realW = Math.min(w - 90 * s, Math.max(420 * s, ctx.measureText(cfg.cta).width + 90 * s));
      const ctaH = 82 * s;
      const ctaX = (w - realW) / 2;
      const ctaY = h - 224 * s + (1 - enter) * 18 * s;
      ctx.fillStyle = '#e8c470';
      roundRect(ctx, ctaX, ctaY, realW, ctaH, 41 * s);
      ctx.fill();
      ctx.strokeStyle = '#fff8e8';
      ctx.lineWidth = 3 * s;
      ctx.stroke();
      ctx.fillStyle = '#261b12';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.cta, w / 2, ctaY + ctaH / 2 + 1 * s);
      ctx.restore();
    }

    ctx.font = `700 ${Math.round(24 * s)}px ${FONT_BODY}`;
    ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
    ctx.textAlign = 'left';
    ctx.fillText('REALM · realm.uno', 52 * s, h - 108 * s);

    const barX = 52 * s;
    const barY = h - 84 * s;
    const barW = w - 104 * s;
    ctx.fillStyle = 'rgba(255, 250, 240, 0.25)';
    roundRect(ctx, barX, barY, barW, 6 * s, 3 * s);
    ctx.fill();
    ctx.fillStyle = '#e8c470';
    roundRect(ctx, barX, barY, Math.max(12 * s, barW * progress), 6 * s, 3 * s);
    ctx.fill();
  }
}

