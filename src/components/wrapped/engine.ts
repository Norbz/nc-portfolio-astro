// PS1-style renderer for the /2027 page.
// The scene renders at a low internal resolution into a render target, then a
// post pass quantises it to a few gray levels with a 4x4 Bayer matrix and
// outputs them as black at matching opacity, so the page yellow shows through.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BAYER_GLSL = /* glsl */ `
const float PS1_BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
float ps1Bayer(vec2 p) {
  ivec2 i = ivec2(mod(floor(p), 4.0));
  return (PS1_BAYER[i.x + i.y * 4] + 0.5) / 16.0;
}
`;

// Uniforms shared by every patched material.
export const globals = {
  uSnap: { value: new THREE.Vector2(160, 120) },
  uFogNear: { value: 26 },
  uFogFar: { value: 46 },
};

// Per-vignette "drawing" progress: edges appear first, then faces, sweeping
// upward from uRevealMin to uRevealMax (world Y).
export interface Reveal {
  uReveal: { value: number };
  uRevealMin: { value: number };
  uRevealMax: { value: number };
}

export const makeReveal = (min: number, max: number): Reveal => ({
  uReveal: { value: 0 },
  uRevealMin: { value: min },
  uRevealMax: { value: max },
});

type Kind = 'face' | 'line' | 'ground';

// Phase window inside uReveal for each kind: [start, length].
const PHASE: Record<Kind, [number, number]> = {
  line: [0, 0.55],
  face: [0.35, 0.65],
  ground: [0.5, 0.5],
};

function patch(material: THREE.Material, reveal: Reveal, kind: Kind) {
  const [start, length] = PHASE[kind];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, globals, reveal);
    const header = /* glsl */ `
uniform vec2 uSnap;
uniform float uFogNear;
uniform float uFogFar;
uniform float uReveal;
uniform float uRevealMin;
uniform float uRevealMax;
varying vec3 vPs1World;
varying float vPs1Depth;
`;
    shader.vertexShader = header + shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
vPs1Depth = -mvPosition.z;
vPs1World = (modelMatrix * vec4(transformed, 1.0)).xyz;
gl_Position.xy = floor(gl_Position.xy / gl_Position.w * uSnap + 0.5) / uSnap * gl_Position.w;`,
    );
    shader.fragmentShader = header + BAYER_GLSL + shader.fragmentShader.replace(
      'void main() {',
      /* glsl */ `void main() {
  float ps1B = ps1Bayer(gl_FragCoord.xy);
  float ps1R = clamp((uReveal - ${start.toFixed(2)}) / ${length.toFixed(2)}, 0.0, 1.0);
  float ps1K = (vPs1World.y - uRevealMin) / max(uRevealMax - uRevealMin, 0.001);
  if (ps1K > ps1R * 1.25 - 0.25 + ps1B * 0.25 || ps1R <= 0.0) discard;
  if (smoothstep(uFogNear, uFogFar, vPs1Depth) > ps1B) discard;`,
    );
    if (kind === 'ground') {
      // Alpha 0.5 tags the pixel as "ground" for the post pass, red carries
      // the shadow amount.
      shader.fragmentShader = shader.fragmentShader.replace(
        /}\s*$/,
        'gl_FragColor = vec4(1.0 - getShadowMask(), 0.0, 0.0, 0.5);\n}',
      );
    }
  };
  material.customProgramCacheKey = () => `ps1-${kind}`;
}

// Builds meshes for one vignette. Every material shares the vignette reveal.
export class Kit {
  private faceCache = new Map<number, THREE.MeshLambertMaterial>();
  readonly lineMaterial: THREE.LineBasicMaterial;
  readonly casters: THREE.Mesh[] = [];

  constructor(readonly reveal: Reveal) {
    this.lineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
    patch(this.lineMaterial, reveal, 'line');
  }

  material(gray: number) {
    let material = this.faceCache.get(gray);
    if (!material) {
      material = new THREE.MeshLambertMaterial({
        color: new THREE.Color(gray, gray, gray),
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      patch(material, this.reveal, 'face');
      this.faceCache.set(gray, material);
    }
    return material;
  }

  // Lit materials follow the scene light, unlit ones suit screens.
  textured(texture: THREE.Texture, lit = true) {
    const options = { map: texture, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const material = lit ? new THREE.MeshLambertMaterial(options) : new THREE.MeshBasicMaterial(options);
    patch(material, this.reveal, 'face');
    return material;
  }

  mesh(geometry: THREE.BufferGeometry, gray: number | THREE.Material, edges = true) {
    const material = typeof gray === 'number' ? this.material(gray) : gray;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.casters.push(mesh);
    if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), this.lineMaterial));
    return mesh;
  }

  // Black triangle wireframe, for surfaces that deform every frame (sea).
  wire(geometry: THREE.BufferGeometry) {
    const material = new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true });
    patch(material, this.reveal, 'line');
    return new THREE.Mesh(geometry, material);
  }

  box(w: number, h: number, d: number, gray: number, edges = true) {
    return this.mesh(new THREE.BoxGeometry(w, h, d), gray, edges);
  }

  cylinder(rt: number, rb: number, h: number, segments: number, gray: number, edges = true) {
    return this.mesh(new THREE.CylinderGeometry(rt, rb, h, segments), gray, edges);
  }

  cone(r: number, h: number, segments: number, gray: number, edges = true) {
    return this.mesh(new THREE.ConeGeometry(r, h, segments), gray, edges);
  }

  sphere(r: number, gray: number, w = 6, h = 4, edges = true) {
    return this.mesh(new THREE.SphereGeometry(r, w, h), gray, edges);
  }

  torus(r: number, tube: number, gray: number, edges = true) {
    return this.mesh(new THREE.TorusGeometry(r, tube, 4, 8), gray, edges);
  }

  // Invisible floor that only displays the dithered shadows.
  ground(w: number, d: number) {
    const material = new THREE.ShadowMaterial();
    material.transparent = false;
    material.blending = THREE.NoBlending;
    patch(material, this.reveal, 'ground');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Voxel text from the pixel font below, centred on X, baseline at y = 0.
  // Glyphs taller than 5 rows (accents) extend above the cap height.
  voxelText(text: string, size: number, depth: number, gray: number) {
    const geometries: THREE.BufferGeometry[] = [];
    const glyphs = text.split('').map((c) => FONT[c] ?? FONT[' ']);
    const width = glyphs.reduce((sum, rows) => sum + rows[0].length + 1, -1);
    let left = 0;
    for (const rows of glyphs) {
      rows.forEach((row, y) => {
        row.split('').forEach((cell, x) => {
          if (cell !== '#') return;
          const g = new THREE.BoxGeometry(size, size, depth);
          g.translate((left + x - width / 2 + 0.5) * size, (rows.length - 1 - y + 0.5) * size, 0);
          geometries.push(g);
        });
      });
      left += rows[0].length + 1;
    }
    return this.mesh(mergeGeometries(geometries), gray);
  }
}

// Pixel font: 5 rows, 3 columns for most glyphs. Accented capitals add rows
// above the cap height.
const FONT: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['###', '#.#', '#.#', '#.#', '###'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  É: ['..#', '.#.', '...', '###', '#..', '##.', '#..', '###'],
  Û: ['.#.', '#.#', '...', '#.#', '#.#', '#.#', '#.#', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  ' ': ['...', '...', '...', '...', '...'],
};

// Canvas texture drawn at low resolution, sampled without filtering.
export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

const POST_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
varying vec2 vUv;
${BAYER_GLSL}
void main() {
  vec4 c = texture2D(tScene, vUv);
  float b = ps1Bayer(gl_FragCoord.xy);
  if (c.a < 0.25) { gl_FragColor = vec4(0.0); return; }
  if (c.a < 0.75) {
    // Ground: shadow becomes a 50% black dither on the yellow.
    gl_FragColor = c.r * 0.5 > b ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(0.0);
    return;
  }
  // Gray levels become black ink opacity: white leaves the yellow visible,
  // black covers it. The output is premultiplied, so RGB stays at 0.
  float l = pow(dot(c.rgb, vec3(0.299, 0.587, 0.114)), 1.0 / 2.2);
  float v = clamp(floor(l * 3.0 + b) / 3.0, 0.0, 1.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - v);
}
`;

export class Ps1Renderer {
  readonly renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMaterial: THREE.ShaderMaterial;
  width = 1;
  height = 1;

  constructor(readonly canvas: HTMLCanvasElement, readonly lines = 240) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: this.target.texture } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));
  }

  resize(cssWidth: number, cssHeight: number) {
    // The shorter side gets `lines` pixels, so portrait screens keep the same density.
    const scale = Math.min(1, this.lines / Math.max(1, Math.min(cssWidth, cssHeight)));
    const width = Math.max(1, Math.round(cssWidth * scale));
    const height = Math.max(1, Math.round(cssHeight * scale));
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.target.setSize(width, height);
    globals.uSnap.value.set(width / 2, height / 2);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  dispose() {
    this.target.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }
}
