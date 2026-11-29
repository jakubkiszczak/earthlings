// Woda animowana na GPU (shader), w siatce pikseli świata – dane z water_a.png (poziom, dwa pola falowania) i water_b.png
// (piana). Ten sam wzór co dawna wersja na CPU: pasma fal, piana przy brzegu, dithering Bayera, paleta 9 kolorów,
// odświeżanie 10× na sekundę (pikselowy styl). Siatka obejmuje tylko prostokąt z wodą; komórka bez wody nic nie kosztuje.
import { Container, Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';
import { readPixels } from '../assets';

const fr = (v: number) => v - Math.floor(v);

const VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUV;
out vec4 fragColor;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec4 uT;          // fr(t*0.04), fr(t*0.07), fr(t*0.1), (t*1.6) mod 2pi
uniform float uStep;      // floor(t*6)
uniform vec4 uPal[9];     // paleta wody (0–255)
uniform vec4 uBy[4];      // macierz Bayera (wiersze)
void main() {
  ivec2 p = ivec2(floor(vUV));
  vec4 a = texelFetch(uA, p, 0);
  float ar = floor(a.r * 255.0 + 0.5);
  if (ar < 0.5) discard;
  float f1 = a.g, f2 = a.b;
  float q = floor(texelFetch(uB, p, 0).r * 255.0 + 0.5) / 20.0 - 4.0;
  float x = float(p.x), y = float(p.y);
  float v = (ar - 1.0) / 18.0;
  if (abs(fract(f2 * 2.0 + uT.x) - 0.5) < 0.06) v -= 1.0;
  if (abs(fract(f2 * 3.0 - uT.y) - 0.5) < 0.03) v += 1.0;
  if (abs(fract(f1 * 4.0 + uT.z) - 0.5) < 0.035) v += 2.0;
  if (q < 0.7 * sin(uT.w + x * 0.13 + y * 0.07) + 0.45) v = 7.3 + float((p.x + p.y + int(uStep)) & 1);
  v += uBy[p.y & 3][p.x & 3] - 0.47;
  int i = int(clamp(floor(v + 0.5), 0.0, 8.0));
  fragColor = vec4(uPal[i].rgb / 255.0, 1.0);
}`;

let program: GlProgram | null = null;

/** W×H – rozmiar obrazu komórki, WA – paleta wody, BY – macierz Bayera */
export function createWater(W: number, H: number, WA: [number, number, number][], BY: number[][], imgA: HTMLImageElement, imgB: HTMLImageElement) {
  // prostokąt z wodą (tylko on jest rysowany)
  const A = readPixels(imgA);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++) {
      if (A[row + x * 4] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const view = new Container();
  if (x1 < 0) return { sprite: view, destroy() { view.destroy(); }, update() { /* brak wody */ } };

  const texA = Texture.from(imgA), texB = Texture.from(imgB);
  for (const t of [texA, texB]) { t.source.scaleMode = 'nearest'; t.source.autoGenerateMipmaps = false; }
  const X1 = x1 + 1, Y1 = y1 + 1;
  const geometry = new Geometry({
    attributes: {
      aPosition: [x0, y0, X1, y0, X1, Y1, x0, Y1],
      aUV: [x0, y0, X1, y0, X1, Y1, x0, Y1],
    },
    indexBuffer: [0, 1, 2, 0, 2, 3],
  });
  program ??= GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'glastemia-water' });
  const pal = new Float32Array(36);
  WA.slice(0, 9).forEach((c, i) => pal.set([c[0], c[1], c[2], 255], i * 4));
  const by = new Float32Array(16);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) by[y * 4 + x] = BY[y][x];
  const uniforms = {
    uT: { value: new Float32Array(4), type: 'vec4<f32>' as const },
    uStep: { value: 0, type: 'f32' as const },
    uPal: { value: pal, type: 'vec4<f32>' as const, size: 9 },
    uBy: { value: by, type: 'vec4<f32>' as const, size: 4 },
  };
  const shader = new Shader({ glProgram: program, resources: { uA: texA.source, uB: texB.source, waterUniforms: uniforms } });
  const mesh = new Mesh({ geometry, shader });
  view.addChild(mesh);

  const setTime = (t: number) => {
    const u = shader.resources.waterUniforms.uniforms;
    const T = u.uT as Float32Array;
    T[0] = fr(t * 0.04); T[1] = fr(t * 0.07); T[2] = fr(t * 0.1); T[3] = (t * 1.6) % (Math.PI * 2);
    u.uStep = Math.floor(t * 6);
    shader.resources.waterUniforms.update();
  };
  setTime(0);

  // jak dawniej: nowy obraz wody 10× na sekundę
  let acc = 0;
  return {
    sprite: view as Container,
    destroy() { view.destroy({ children: true }); geometry.destroy(); texA.destroy(true); texB.destroy(true); },
    update(t: number, dt: number) {
      acc += dt;
      if (acc > 0.1) { setTime(t); acc = 0; }
    },
  };
}
