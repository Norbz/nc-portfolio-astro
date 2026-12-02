// Vignettes of the /2027 page. Each one is a small diorama built from
// primitives, with local coordinates (ground at y = 0) and a camera view.
import * as THREE from 'three';
import type { Kit } from './engine';
import { chapters } from './chapters';

export interface View {
  cam: THREE.Vector3;
  look: THREE.Vector3;
}

export interface VignetteSetup {
  // Camera view for the local animation progress p (0 to 1).
  view(p: number): View;
  // Called every frame while the vignette is visible.
  update(p: number, time: number): void;
  // Light direction override (local, unnormalised), for the summer sun.
  light?(p: number): THREE.Vector3;
}

export interface VignetteSpec {
  height: number;
  build(kit: Kit, group: THREE.Group): VignetteSetup;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
export const seq = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));
const fixed = (cam: THREE.Vector3, look: THREE.Vector3) => () => ({ cam, look });

function put<T extends THREE.Object3D>(parent: THREE.Object3D, object: T, x = 0, y = 0, z = 0, ry = 0): T {
  object.position.set(x, y, z);
  object.rotation.y = ry;
  parent.add(object);
  return object;
}

function random(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Low-resolution canvas thresholded to pure black and white after drawing.
class Screen {
  readonly canvas = document.createElement('canvas');
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;

  constructor(readonly width: number, readonly height: number, draw?: (ctx: CanvasRenderingContext2D) => void) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    if (draw) this.draw(draw);
  }

  draw(fn: (ctx: CanvasRenderingContext2D) => void) {
    const { ctx, width, height } = this;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    fn(ctx);
    const image = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = image.data[i] > 110 ? 255 : 0;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    this.texture.needsUpdate = true;
  }
}

function waves(mesh: THREE.Mesh, amplitude: number) {
  const position = mesh.geometry.attributes.position as THREE.BufferAttribute;
  const base = Float32Array.from(position.array as Float32Array);
  return (time: number) => {
    for (let i = 0; i < position.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      // Plane geometry lies in XY before the -90deg X rotation, Z is the height.
      position.setZ(i, (Math.sin(x * 0.9 + time * 1.4) + Math.cos(y * 0.7 + time)) * amplitude);
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };
}

// Wireframe sea plus a shadow catcher just under it.
function sea(kit: Kit, group: THREE.Group, size: number) {
  const mesh = kit.wire(new THREE.PlaneGeometry(size, size, 12, 12));
  mesh.rotation.x = -Math.PI / 2;
  group.add(mesh);
  put(group, kit.ground(size, size), 0, -0.1, 0);
  return waves(mesh, 0.12);
}

const surface: VignetteSpec = {
  height: 3.5,
  build(kit, g) {
    const swell = sea(kit, g, 18);
    const buoy = put(g, new THREE.Group());
    put(buoy, kit.sphere(0.7, 0.95, 8, 6), 0, 0.35, 0);
    put(buoy, kit.cylinder(0.04, 0.04, 2.2, 4, 0.15), 0, 1.6, 0);
    const flag = new Screen(32, 20, (ctx) => {
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(32, 20);
      ctx.stroke();
    });
    put(buoy, kit.mesh(new THREE.BoxGeometry(1.2, 0.75, 0.03), kit.textured(flag.texture)), 0.62, 2.25, 0);
    return {
      view: (p) => ({ cam: v(0, 4.2 - p, 8.5 - p * 2), look: v(0, 1, 0) }),
      update(p, time) {
        swell(time);
        buoy.position.y = Math.sin(time * 1.4) * 0.1;
        buoy.rotation.z = Math.sin(time * 1.1) * 0.08;
      },
    };
  },
};

// Dark tower: stepped base, tapering shaft with buttress spires, two horns
// at the top and the eye between them. The eye is the lightest object of the
// scene, so it renders as the page yellow inside a black outline.
function darkTower(kit: Kit) {
  const ink = 0.12;
  const tower = new THREE.Group();
  put(tower, kit.box(2.4, 0.6, 2.4, 0.2), 0, 0.3, 0);
  put(tower, kit.box(1.8, 0.8, 1.8, ink), 0, 1, 0);
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) put(tower, kit.cone(0.22, 1.6, 4, ink), x, 1.4, z);
  put(tower, kit.cylinder(0.45, 0.85, 4.2, 6, ink), 0, 3.5, 0);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const height = i % 2 ? 1.8 : 2.6;
    put(tower, kit.cone(0.2, height, 4, 0.2), Math.cos(angle) * 0.8, 1.4 + height / 2, Math.sin(angle) * 0.8);
  }
  put(tower, kit.box(1.4, 0.4, 0.8, ink), 0, 5.8, 0);
  for (const side of [-1, 1]) {
    const horn = put(tower, kit.cone(0.16, 1.5, 4, ink), side * 0.56, 6.7, 0);
    horn.rotation.z = -side * 0.25;
  }
  const eye = put(tower, new THREE.Group(), 0, 6.55, 0.1);
  put(eye, kit.sphere(0.28, 1, 8, 6)).scale.set(1.35, 0.75, 0.35);
  put(eye, kit.box(0.07, 0.34, 0.06, 0), 0, 0, 0.1);
  return { tower, eye };
}

const quest: VignetteSpec = {
  height: 7.4,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    // Volcano: a truncated cone.
    put(g, kit.cylinder(0.35, 2, 3.6, 6, 0.45), -3.4, 1.8, -3.4);
    put(g, kit.cone(1.5, 3, 5, 0.65), -1.4, 1.5, -4.4);
    put(g, kit.cone(1.2, 2.4, 5, 0.4), 1.2, 1.2, -4.6);
    const { tower, eye } = darkTower(kit);
    put(g, tower, 3.3, 0, -3.4).scale.setScalar(0.85);
    put(g, kit.box(1.4, 0.6, 1.4, 0.55), 0, 0.3, 0);
    const banners = [-1.6, 1.6].map((x) => {
      put(g, kit.cylinder(0.04, 0.04, 2.4, 4, 0.2), x, 1.2, 0.2);
      return put(g, kit.box(0.6, 0.9, 0.03, 0.9), x + 0.32, 1.9, 0.2);
    });
    const ring = put(g, kit.torus(0.5, 0.11, 0.95), 0, 0.85, 0);
    return {
      view: (p) => ({ cam: v(0.6, 2.2 + p * 0.4, 9 - p * 2), look: v(0.5, 2.6, -1.5) }),
      update(p, time) {
        ring.position.y = 0.85 + ease(seq(p, 0.1, 0.7)) * 1.6;
        ring.rotation.y = time * 1.2;
        banners.forEach((b, i) => (b.rotation.y = Math.sin(time * 2 + i) * 0.4));
        eye.rotation.y = -0.4 + Math.sin(time * 0.7) * 0.5;
      },
    };
  },
};

const signed: VignetteSpec = {
  height: 3.2,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    put(g, kit.box(5, 0.2, 2.6, 0.7), 0, 1.6, 0);
    for (const [x, z] of [[-2.3, -1.1], [2.3, -1.1], [-2.3, 1.1], [2.3, 1.1]]) put(g, kit.box(0.18, 1.5, 0.18, 0.3), x, 0.75, z);
    put(g, kit.box(1.2, 0.02, 1.6, 1), -1.2, 1.71, 0.3, 0.15);
    const signatureGeometry = new THREE.BoxGeometry(1, 0.03, 0.06);
    signatureGeometry.translate(0.5, 0, 0);
    const signature = put(g, kit.mesh(signatureGeometry, 0, false), -1.65, 1.73, 0.8, 0.15);
    const pen = put(g, kit.cylinder(0.05, 0.02, 0.9, 5, 0.1), -1.65, 2.05, 0.8);
    pen.rotation.z = -0.6;
    put(g, kit.box(1.8, 0.08, 1.2, 0.35), 1.3, 1.74, 0);
    const hinge = put(g, new THREE.Group(), 1.3, 1.78, -0.6);
    hinge.rotation.x = -0.25;
    put(hinge, kit.box(1.8, 1.2, 0.06, 0.25), 0, 0.6, 0);
    const inbox = new Screen(48, 32, (ctx) => {
      for (let i = 0; i < 6; i++) ctx.fillRect(4, 3 + i * 5, 16 + ((i * 13) % 24), 2);
    });
    put(hinge, kit.mesh(new THREE.PlaneGeometry(1.6, 1.05), kit.textured(inbox.texture, false), false), 0, 0.6, 0.035);

    const envelope = new Screen(16, 12, (ctx) => {
      ctx.fillRect(0, 0, 16, 12);
      ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(8, 7);
      ctx.lineTo(16, 0);
      ctx.stroke();
    });
    const envelopeMaterial = kit.textured(envelope.texture);
    const rand = random(7);
    const from = v(1.3, 2.4, -0.4);
    const mails = Array.from({ length: 28 }, (_, i) => {
      const mesh = put(g, kit.mesh(new THREE.BoxGeometry(0.5, 0.04, 0.34), envelopeMaterial));
      const to = v(-3.2 + rand() * 6.4, 0.03 + rand() * 0.1, 1.6 + rand() * 1.6);
      return { mesh, to, spin: rand() * 6, delay: 0.3 + i * 0.022 };
    });
    return {
      view: (p) => ({ cam: v(0, 4.2 + p * 1.2, 6 + p * 2.5), look: v(0, 1.3, 0.4) }),
      update(p) {
        const sign = seq(p, 0, 0.3);
        signature.scale.x = Math.max(0.001, sign);
        pen.position.x = -1.65 + sign * 0.95;
        for (const mail of mails) {
          const t = seq(p, mail.delay, mail.delay + 0.2);
          mail.mesh.visible = t > 0;
          mail.mesh.position.lerpVectors(from, mail.to, t);
          mail.mesh.position.y += Math.sin(t * Math.PI) * 2.2;
          mail.mesh.rotation.set(0, mail.spin * (1 - t) + mail.spin, Math.sin(t * Math.PI) * 1.2);
        }
      },
    };
  },
};

const codep: VignetteSpec = {
  height: 4,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    put(g, kit.box(4.4, 3, 0.2, 0.25), 0, 2.1, -0.5);
    put(g, kit.box(4.4, 0.3, 0.22, 0.1), 0, 3.6, -0.5);
    const header = new Screen(64, 8, (ctx) => {
      ctx.font = 'bold 7px monospace';
      ctx.fillText('CODEP', 2, 7);
      for (let i = 0; i < 3; i++) ctx.fillRect(40 + i * 8, 3, 5, 2);
    });
    const hero = new Screen(64, 18, (ctx) => {
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 64; x += 2) ctx.lineTo(x, 11 + Math.sin(x / 5) * 3);
      ctx.stroke();
    });
    const blank = kit.material(0.95);
    const blocks = [
      { w: 4, h: 0.4, y: 3.15, x: 0, m: kit.textured(header.texture, false) },
      { w: 4, h: 1.1, y: 2.3, x: 0, m: kit.textured(hero.texture, false) },
      { w: 1.9, h: 0.8, y: 1.25, x: -1.05, m: blank },
      { w: 1.9, h: 0.8, y: 1.25, x: 1.05, m: blank },
      { w: 4, h: 0.25, y: 0.75, x: 0, m: kit.material(0.6) },
    ].map((b, i) => ({ ...b, mesh: put(g, kit.mesh(new THREE.BoxGeometry(b.w, b.h, 0.08), b.m), b.x, b.y, -0.36), i }));
    put(g, kit.cylinder(0.35, 0.35, 1.6, 8, 0.6), 2.9, 0.8, 1.1);
    put(g, kit.sphere(0.35, 0.6, 8, 4), 2.9, 1.6, 1.1);
    put(g, kit.box(0.14, 0.25, 0.14, 0.15), 2.9, 2, 1.1);
    for (const x of [-2.9, -2.3]) {
      const fin = put(g, kit.box(0.45, 0.06, 1.2, 0.2), x, 0.03, 1.3, 0.2);
      fin.scale.x = 1;
    }
    const rand = random(3);
    const bubbles = Array.from({ length: 12 }, () => ({
      mesh: put(g, kit.sphere(0.06 + rand() * 0.1, 1, 4, 3)),
      offset: rand() * 5,
      x: rand() * 0.6 - 0.3,
    }));
    return {
      view: (p) => ({ cam: v(1.2, 2.6 + p * 0.6, 10 - p * 1.2), look: v(0.6, 1.9, -0.2) }),
      update(p, time) {
        for (const b of blocks) {
          const t = ease(seq(p, 0.05 + b.i * 0.1, 0.25 + b.i * 0.1));
          b.mesh.visible = t > 0;
          b.mesh.position.y = b.y + (1 - t) * 3;
        }
        for (const b of bubbles) {
          const y = (time * 0.7 + b.offset) % 5;
          b.mesh.position.set(2.9 + b.x + Math.sin(time * 3 + b.offset) * 0.15 - y * 0.35, 2.2 + y, 1.1 - y * 0.2);
        }
      },
    };
  },
};

// Cooking pot shared by the two Mijote vignettes. `bands` adds two rings
// around the body so it also reads as a database cylinder.
function makePot(kit: Kit, r: number, h: number, bands = false) {
  const pot = new THREE.Group();
  put(pot, kit.cylinder(r, r * 0.93, h, 10, 0.35), 0, h / 2, 0);
  for (const x of [-r - 0.08, r + 0.08]) {
    const handle = put(pot, kit.torus(r * 0.2, r * 0.06, 0.2), x, h * 0.78, 0, Math.PI / 2);
    handle.rotation.x = Math.PI / 2;
  }
  if (bands) {
    for (const y of [h * 0.33, h * 0.66]) put(pot, kit.torus(r * 0.98, 0.035, 0.1, false), 0, y, 0).rotation.x = Math.PI / 2;
  }
  const lidY = h + 0.04;
  const lid = put(pot, new THREE.Group(), 0, lidY, 0);
  put(lid, kit.cylinder(r + 0.04, r + 0.04, 0.08, 10, 0.55));
  put(lid, kit.sphere(r * 0.17, 0.2, 6, 4), 0, 0.12, 0);
  return { pot, lid, lidY };
}

const mockups: VignetteSpec = {
  height: 3,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    const wire = new Screen(24, 16, (ctx) => {
      ctx.strokeRect(0.5, 0.5, 23, 15);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(24, 16);
      ctx.moveTo(24, 0);
      ctx.lineTo(0, 16);
      ctx.stroke();
    });
    const wireMaterial = kit.textured(wire.texture, false);
    const phones = [
      [-1.5, 1.1, -0.3, 0.35],
      [0, 1.25, -0.6, 0],
      [1.5, 1.1, -0.3, -0.35],
    ].map(([x, y, z, ry]) => {
      const phone = put(g, new THREE.Group(), x, y, z, ry);
      put(phone, kit.box(1, 2, 0.1, 0.12));
      put(phone, kit.mesh(new THREE.PlaneGeometry(0.86, 1.8), kit.material(1), false), 0, 0, 0.051);
      const parts = [
        { mesh: put(phone, kit.box(0.7, 0.1, 0.02, 0.45)), y: 0.72 },
        { mesh: put(phone, kit.mesh(new THREE.BoxGeometry(0.7, 0.5, 0.02), wireMaterial)), y: 0.3 },
        { mesh: put(phone, kit.box(0.7, 0.06, 0.02, 0.6)), y: -0.08 },
        { mesh: put(phone, kit.box(0.5, 0.06, 0.02, 0.6)), y: -0.22 },
        { mesh: put(phone, kit.box(0.7, 0.25, 0.02, 0.45)), y: -0.6 },
      ];
      return parts;
    });
    const { pot, lid, lidY } = makePot(kit, 0.7, 0.7);
    put(g, pot, 2.3, 0, 1.5);
    return {
      view: (p) => {
        const angle = -0.35 + p * 0.6;
        return { cam: v(Math.sin(angle) * 7, 2.6, Math.cos(angle) * 7 + 0.8), look: v(0, 1.1, 0.4) };
      },
      update(p, time) {
        phones.forEach((parts, i) => {
          parts.forEach((part, k) => {
            const t = ease(seq(p, 0.05 + i * 0.12 + k * 0.05, 0.25 + i * 0.12 + k * 0.05));
            part.mesh.visible = t > 0;
            part.mesh.position.set((1 - t) * 1.5, part.y, 0.07);
          });
        });
        const open = ease(seq(p, 0.5, 0.8));
        lid.position.y = lidY + open * 0.5 + Math.sin(time * 8) * 0.03 * open;
        lid.rotation.z = open * 0.35;
      },
    };
  },
};

const lab: VignetteSpec = {
  height: 3,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    put(g, kit.box(5, 0.25, 2.4, 0.55), 0, 1.3, 0);
    for (const [x, z] of [[-2.2, -1], [2.2, -1], [-2.2, 1], [2.2, 1]]) put(g, kit.box(0.2, 1.2, 0.2, 0.3), x, 0.6, z);
    put(g, kit.box(1.8, 0.08, 1.3, 0.3), -0.7, 1.47, 0.1);
    const rand = random(11);
    for (let i = 0; i < 6; i++) put(g, kit.cylinder(0.08, 0.08, 0.18, 6, 0.85), -1.4 + rand() * 1.4, 1.6, -0.4 + rand() * 0.9);
    put(g, kit.box(0.4, 0.08, 0.3, 0.08), -0.3, 1.55, 0.3);
    put(g, kit.box(0.3, 0.08, 0.3, 0.08), -1.2, 1.55, 0.45);
    const led = put(g, kit.box(0.14, 0.14, 0.14, 1), 0.05, 1.6, -0.35);
    const on = kit.material(1);
    const off = kit.material(0.05);
    const iron = put(g, new THREE.Group(), 1.4, 1.55, 0.7, -0.4);
    put(iron, kit.cylinder(0.09, 0.09, 0.8, 6, 0.12)).rotation.z = Math.PI / 2;
    put(iron, kit.cone(0.05, 0.45, 5, 0.75), -0.62, 0, 0).rotation.z = Math.PI / 2;
    put(g, kit.box(0.1, 0.9, 0.1, 0.25), 1.5, 1.85, -0.6);
    const gauge = put(g, new THREE.Group(), 1.5, 2.45, -0.6);
    put(gauge, kit.cylinder(0.55, 0.55, 0.12, 12, 0.92)).rotation.x = Math.PI / 2;
    const needle = put(gauge, new THREE.Group(), 0, 0, 0.08);
    put(needle, kit.box(0.04, 0.45, 0.03, 0), 0, 0.2, 0);
    const cable = new THREE.CatmullRomCurve3([v(-0.2, 1.5, -0.4), v(0.4, 1.7, -0.9), v(1.2, 1.5, -0.8), v(1.5, 1.95, -0.6)]);
    put(g, kit.mesh(new THREE.TubeGeometry(cable, 8, 0.04, 3), 0.1, false));
    return {
      view: (p) => ({ cam: v(0.3 - p * 0.6, 2.9, 5.6 - p), look: v(0.2, 1.7, -0.1) }),
      update(p, time) {
        led.material = Math.floor(time * 3) % 2 ? on : off;
        needle.rotation.z = -0.6 + Math.sin(time * 9) * (1 - seq(p, 0.2, 0.9)) * 1.3;
      },
    };
  },
};

const summer: VignetteSpec = {
  height: 3,
  build(kit, g) {
    const swell = sea(kit, g, 18);
    put(g, kit.cylinder(1.9, 2.3, 0.6, 7, 0.9), 0, 0.1, 0);
    const pole = put(g, kit.cylinder(0.04, 0.04, 2, 4, 0.2), 0.4, 1.35, -0.2);
    pole.rotation.z = 0.12;
    // Mid gray: a light canopy turns fully transparent once inked on the yellow.
    put(g, kit.cone(1.1, 0.5, 8, 0.45), 0.28, 2.4, -0.2).rotation.z = 0.12;
    const stripes = new Screen(8, 16, (ctx) => {
      for (let y = 0; y < 16; y += 4) ctx.fillRect(0, y, 8, 2);
    });
    put(g, kit.mesh(new THREE.BoxGeometry(0.8, 0.03, 1.6), kit.textured(stripes.texture)), -0.4, 0.42, 0.3, 0.3);
    const sun = put(g, kit.sphere(0.6, 1, 8, 6));
    sun.castShadow = false;
    const boat = put(g, new THREE.Group(), 4.6, 0, -4);
    put(boat, kit.box(1.2, 0.3, 0.45, 0.3), 0, 0.15, 0);
    put(boat, kit.cone(0.5, 1.4, 3, 0.95), 0, 1, 0);
    const sunAt = (p: number) => {
      const angle = Math.PI * (0.15 + 0.7 * p);
      return v(-Math.cos(angle) * 7, Math.sin(angle) * 5 + 1.5, -5);
    };
    return {
      view: fixed(v(0, 3.2, 8.8), v(0, 1.3, -0.5)),
      light: (p) => sunAt(p).add(v(0, 2, 8)),
      update(p, time) {
        swell(time);
        sun.position.copy(sunAt(p));
        boat.position.y = Math.sin(time * 1.3) * 0.1;
        boat.rotation.z = Math.sin(time) * 0.1;
      },
    };
  },
};

const infra: VignetteSpec = {
  height: 4,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    const front = new Screen(16, 40, (ctx) => {
      for (let y = 3; y < 40; y += 6) ctx.fillRect(2, y, 12, 2);
    });
    const rackFront = kit.textured(front.texture);
    const leds: THREE.Mesh[][] = [];
    [-2.8, -1.8, -0.8].forEach((x) => {
      put(g, kit.box(0.9, 2.4, 0.9, 0.18), x, 1.2, -1);
      put(g, kit.mesh(new THREE.PlaneGeometry(0.7, 2.1), rackFront, false), x, 1.2, -0.54);
      leds.push([0.5, 0.9, 1.6].map((y) => put(g, kit.box(0.08, 0.08, 0.04, 0.05, false), x + 0.28, y, -0.52)));
    });
    // The database is a Mijote pot: packets drop in under the open lid.
    const { pot, lid, lidY } = makePot(kit, 0.85, 1.1, true);
    put(g, pot, 2.3, 0, -0.6);
    lid.rotation.z = -0.5;
    const steam = Array.from({ length: 5 }, (_, i) => ({ mesh: put(g, kit.sphere(0.1 + i * 0.02, 1, 4, 3)), offset: i / 5 }));
    put(g, kit.box(4.2, 0.12, 0.12, 0.5), -0.7, 0.06, 0.4);
    [-2.8, -1.8, -0.8].forEach((x) => put(g, kit.box(0.12, 0.12, 0.85, 0.5), x, 0.06, -0.05));
    const packets = Array.from({ length: 6 }, (_, i) => ({ mesh: put(g, kit.box(0.18, 0.18, 0.18, 1)), offset: i / 6 }));
    const code = new Screen(48, 64, (ctx) => {
      const rand = random(5);
      for (let y = 2; y < 64; y += 4) {
        const indent = Math.floor(rand() * 3) * 4;
        ctx.fillRect(2 + indent, y, 6 + Math.floor(rand() * 30), 2);
      }
    });
    code.texture.wrapT = THREE.RepeatWrapping;
    code.texture.repeat.set(1, 0.5);
    const panel = put(g, new THREE.Group(), 0.2, 3.5, -1.4);
    panel.rotation.x = 0.15;
    put(panel, kit.box(2.4, 1.4, 0.08, 0.1));
    put(panel, kit.mesh(new THREE.PlaneGeometry(2.2, 1.2), kit.textured(code.texture, false), false), 0, 0, 0.045);
    const on = kit.material(1);
    const off = kit.material(0.05);
    return {
      view: (p) => ({ cam: v(-1.6 + p * 3, 2.9, 6.6), look: v(-0.8 + p * 1.6, 1.6, -0.6) }),
      update(p, time) {
        leds.forEach((rack, r) =>
          rack.forEach((led, k) => (led.material = p > 0.15 + r * 0.2 && Math.floor(time * 4 + k + r) % 3 ? on : off)),
        );
        for (const packet of packets) {
          const t = (time * 0.25 + packet.offset) % 1;
          if (t < 0.75) {
            packet.mesh.position.set(-2.8 + (t / 0.75) * 4.2, 0.24, 0.4);
          } else {
            const u = (t - 0.75) / 0.25;
            packet.mesh.position.set(1.4 + u * 0.9, 0.24 + u * 0.8 + Math.sin(u * Math.PI) * 1.2, 0.4 - u);
          }
          packet.mesh.visible = t < 0.98;
        }
        lid.position.set(0.3, lidY + 0.2 + Math.abs(Math.sin(time * 9)) * 0.05, 0);
        for (const puff of steam) {
          const k = (time * 0.4 + puff.offset) % 1;
          puff.mesh.position.set(2.3 + Math.sin(time * 2 + puff.offset * 6) * 0.2, 1.3 + k * 2, -0.6);
          puff.mesh.visible = k < 0.9;
        }
        code.texture.offset.y = -time * 0.08;
      },
    };
  },
};

const migration: VignetteSpec = {
  height: 3,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    const old = put(g, new THREE.Group(), -2.9, 0.3, 0);
    put(old, kit.box(2.4, 0.6, 2.4, 0.3));
    put(old, kit.box(1.6, 0.02, 0.05, 0, false), 0.1, 0.31, 0.2, 0.7);
    put(g, kit.box(2.4, 0.6, 2.4, 0.9), 2.9, 0.3, 0);
    put(g, kit.box(3, 0.15, 0.9, 0.2), 0, 1.1, 0);
    for (const x of [-1.2, 1.2]) put(g, kit.box(0.15, 1, 0.15, 0.3), x, 0.5, 0);
    put(g, kit.cylinder(0.2, 0.25, 3, 6, 0.4), 0, 1.5, -1.6);
    const arm = put(g, new THREE.Group(), 0, 3, -1.6);
    put(arm, kit.box(3, 0.15, 0.15, 0.4), 0.8, 0, 0);
    put(arm, kit.box(0.04, 0.8, 0.04, 0.1), 2.2, -0.4, 0);
    const slots = (cx: number, y: number) =>
      Array.from({ length: 6 }, (_, k) => v(cx + ((k % 3) - 1) * 0.65, y + Math.floor(k / 3) * 0.5, 0.3 - (k % 2) * 0.3));
    const fromSlots = slots(-2.9, 0.85);
    const toSlots = slots(2.9, 0.85);
    const parcels = fromSlots.map(() => put(g, kit.box(0.48, 0.48, 0.48, 0.6)));
    const a = v(-1.4, 1.43, 0);
    const b = v(1.4, 1.43, 0);
    const pos = new THREE.Vector3();
    return {
      view: (p) => ({ cam: v(-1.5 + p * 3, 3.6, 7.4), look: v(-0.5 + p, 1, 0) }),
      update(p, time) {
        const sink = ease(seq(p, 0.6, 1));
        old.position.y = 0.3 - sink * 0.5;
        old.rotation.z = sink * 0.12;
        arm.rotation.y = Math.sin(time * 0.8) * 0.6;
        parcels.forEach((parcel, k) => {
          const t = seq(p, k * 0.1, k * 0.1 + 0.35);
          const start = fromSlots[k].clone().setY(fromSlots[k].y - sink * 0.5);
          if (t < 0.2) pos.lerpVectors(start, a, t / 0.2);
          else if (t < 0.8) pos.lerpVectors(a, b, (t - 0.2) / 0.6);
          else pos.lerpVectors(b, toSlots[k], (t - 0.8) / 0.2);
          parcel.position.copy(pos);
        });
      },
    };
  },
};

const highscore: VignetteSpec = {
  height: 4,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    put(g, kit.box(1.6, 1.6, 1.1, 0.22), 0, 0.8, 0);
    const panel = put(g, kit.box(1.6, 0.15, 0.7, 0.35), 0, 1.68, 0.45);
    panel.rotation.x = 0.3;
    put(g, kit.box(1.6, 1.7, 0.9, 0.22), 0, 2.6, -0.1);
    const marquee = new Screen(48, 12, (ctx) => {
      ctx.font = 'bold 9px monospace';
      ctx.fillText('2026', 13, 10);
    });
    put(g, kit.box(1.7, 0.45, 1, 0.9), 0, 3.65, -0.1);
    put(g, kit.mesh(new THREE.PlaneGeometry(1.4, 0.35), kit.textured(marquee.texture, false), false), 0, 3.65, 0.41);
    put(g, kit.cylinder(0.03, 0.03, 0.3, 4, 0.1), -0.35, 1.9, 0.45);
    put(g, kit.sphere(0.09, 0, 6, 4), -0.35, 2.06, 0.45);
    for (const x of [0.2, 0.45]) put(g, kit.cylinder(0.08, 0.08, 0.06, 8, 1), x, 1.79, 0.48);
    const stats = chapters.find((c) => c.stats)?.stats ?? [];
    const screen = new Screen(96, 72);
    let shown = -1;
    const drawScores = (rows: number, count: number) => {
      screen.draw((ctx) => {
        ctx.font = 'bold 8px monospace';
        ctx.fillText('HIGH SCORE', 24, 9);
        stats.slice(0, rows).forEach((stat, i) => {
          const value = stat.value === null ? '???' : String(Math.round(stat.value * count));
          // 8px rows: up to 7 stats fit under the title on the 72px screen.
          const y = 19 + i * 8;
          ctx.fillText(`${i + 1} ${stat.label}`, 4, y);
          ctx.fillText(value, 92 - ctx.measureText(value).width, y);
        });
      });
    };
    drawScores(0, 0);
    put(g, kit.mesh(new THREE.PlaneGeometry(1.3, 0.98), kit.textured(screen.texture, false), false), 0, 2.65, 0.36);
    return {
      view: (p) => {
        const t = ease(seq(p, 0, 0.8));
        return { cam: v(1.2 * (1 - t), 2.9 - t * 0.2, 5.6 - t * 2.4), look: v(0, 2.5 + t * 0.15, 0) };
      },
      update(p) {
        const rows = Math.floor(seq(p, 0.1, 0.7) * stats.length);
        const count = seq(p, 0.4, 0.9);
        const key = rows * 1000 + Math.round(count * 40);
        if (key !== shown) {
          shown = key;
          drawScores(rows, count);
        }
      },
    };
  },
};

const newYear: VignetteSpec = {
  height: 3,
  build(kit, g) {
    put(g, kit.ground(16, 12));
    put(g, kit.box(6.4, 0.5, 1.6, 0.85), 0, 0.25, 0);
    const digits = '2027'.split('').map((c, i) => put(g, kit.voxelText(c, 0.3, 0.5, 0.2), (i - 1.5) * 1.35, 0.5, 0));
    for (const x of [-3.6, 3.6]) {
      put(g, kit.cone(0.32, 0.9, 8, 0.95), x, 0.45, 0.6);
      put(g, kit.sphere(0.1, 0.1, 6, 4), x, 0.95, 0.6);
    }
    put(g, kit.cylinder(0.25, 0.25, 0.9, 8, 0.15), 2.6, 0.95, 1.1);
    put(g, kit.cylinder(0.08, 0.2, 0.4, 8, 0.15), 2.6, 1.6, 1.1);
    const cork = put(g, kit.cylinder(0.07, 0.07, 0.14, 6, 0.8), 2.6, 1.85, 1.1);
    const rand = random(27);
    const confetti = Array.from({ length: 48 }, () => ({
      mesh: put(g, kit.box(0.14, 0.01, 0.1, rand() > 0.5 ? 1 : 0.05, false)),
      x: rand() * 8 - 4,
      z: rand() * 3 - 1.2,
      offset: rand() * 6,
      spin: rand() * 4 + 2,
    }));
    return {
      view: (p) => {
        const t = ease(seq(p, 0.2, 1));
        return { cam: v(0, 1.5 + t * 2.2, 5.5 + t * 5), look: v(0, 1.4 + t * 0.2, 0) };
      },
      update(p, time) {
        digits.forEach((digit, i) => {
          const t = seq(p, 0.05 + i * 0.12, 0.25 + i * 0.12);
          // Drop with a small bounce at the landing.
          const bounce = t < 1 ? Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t) : 0;
          digit.visible = t > 0;
          digit.position.y = 0.5 + (1 - ease(t)) * 5 + bounce * 0.6;
        });
        const pop = seq(p, 0.65, 0.9);
        cork.position.y = 1.85 + pop * 4;
        cork.rotation.z = pop * 8;
        cork.visible = pop < 1;
        const fall = seq(p, 0.65, 0.8);
        for (const c of confetti) {
          const y = 6 - ((time * 0.8 + c.offset) % 6);
          c.mesh.visible = fall > 0 && y < 6 * fall + 0.2;
          c.mesh.position.set(c.x + Math.sin(time + c.offset) * 0.3, y, c.z);
          c.mesh.rotation.set(time * c.spin, c.offset, time * c.spin * 0.5);
        }
      },
    };
  },
};

export const vignettes: VignetteSpec[] = [surface, quest, signed, codep, mockups, lab, summer, infra, migration, highscore, newYear];
