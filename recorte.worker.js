import * as ort from './vendor/ort.wasm.min.mjs';
import { contraste, paleta } from './reglas.js';

ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
// Varios núcleos solo con la página aislada: lo logra sw.js desde la segunda vez que se abre. En el APK no hay sw.js y queda en uno.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency) : 1;
const LADO = 320, N = LADO * LADO, MAX = 1000;
let sesion;

async function cargarModelo() {
  const r = await fetch(new URL('./modelos/silueta.onnx', import.meta.url));
  if (!r.ok) throw new Error('No se pudo bajar el modelo de recorte');
  const total = 44173029, partes = [];
  let van = 0;
  for (const lector = r.body.getReader(); ;) {
    const { done, value } = await lector.read();
    if (done) break;
    partes.push(value); van += value.length;
    postMessage({ progreso: Math.min(van / total, 1) });
  }
  const bytes = new Uint8Array(await new Blob(partes).arrayBuffer());
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

function lienzo(w, h) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  return [c, x];
}
function girar(c, grados) {
  const [g, x] = lienzo(c.height, c.width);
  x.translate(g.width / 2, g.height / 2); x.rotate(grados * Math.PI / 180);
  x.drawImage(c, -c.width / 2, -c.height / 2);
  return g;
}

// Alarga los bordes de la foto. El modelo se pierde, o muerde la prenda, cuando esta llega hasta la orilla.
const AIRE = .3;
function conAire(c) {
  const w = c.width, h = c.height, mx = Math.round(w * AIRE), my = Math.round(h * AIRE), W = w + 2 * mx, H = h + 2 * my, [g, x] = lienzo(W, H);
  x.drawImage(c, mx, my);
  x.drawImage(c, 0, 0, 1, h, 0, my, mx, h); x.drawImage(c, w - 1, 0, 1, h, mx + w, my, mx, h);
  x.drawImage(g, 0, my, W, 1, 0, 0, W, my); x.drawImage(g, 0, my + h - 1, W, 1, 0, my + h, W, my);
  return { g, mx, my, w, h };
}

// Probabilidad de prenda (0 a 1) en 320x320 para el trozo [x, y, w, h] de la foto, que puede salirse de ella. tono: lo que da contraste().
async function inferir(s, { g, mx, my }, [bx, by, bw, bh], tono) {
  const [, x] = lienzo(LADO, LADO);
  x.drawImage(g, bx + mx, by + my, bw, bh, 0, 0, LADO, LADO);
  const d = x.getImageData(0, 0, LADO, LADO).data;
  if (tono) for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = 128 + (d[i] - tono.medio[i % 4]) * tono.k; // d recorta solo a 0-255
  let max = 1;
  for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > max) max = d[i];
  const t = new Float32Array(N * 3), media = [.485, .456, .406], desv = [.229, .224, .225];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) t[k * N + i] = (d[i * 4 + k] / max - media[k]) / desv[k];
  const y = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, LADO, LADO]) }))[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
  const r = new Float32Array(N);
  for (let i = 0; i < N; i++) r[i] = (y[i] - lo) / (hi - lo || 1);
  return r;
}

// ¿Encontró algo en el centro de la foto? Si no, el modelo se perdió.
function nota(y) {
  let centro = 0, borde = 0;
  for (let i = 0; i < N; i++) {
    const a = i % LADO, b = i / LADO | 0;
    if (a >= 80 && a < 240 && b >= 80 && b < 240) centro += y[i];
    if (!a || !b || a === LADO - 1 || b === LADO - 1) borde += y[i];
  }
  return centro / 25600 - .5 * borde / (4 * LADO - 4);
}

function dibujarMascara(x, y, [bx, by, bw, bh]) {
  const [cm, xm] = lienzo(LADO, LADO), im = xm.createImageData(LADO, LADO);
  for (let i = 0; i < N; i++) im.data[i * 4 + 3] = y[i] * 255;
  xm.putImageData(im, 0, 0);
  x.drawImage(cm, bx, by, bw, bh);
}
function mascara(w, h, y, caja) {
  const [, x] = lienzo(w, h);
  dibujarMascara(x, y, caja);
  const d = x.getImageData(0, 0, w, h).data, r = new Float32Array(w * h);
  for (let i = 0; i < r.length; i++) r[i] = d[i * 4 + 3] / 255;
  return r;
}

// Agrupa las celdas que cumplen la condición. Devuelve la etiqueta de cada una, el tamaño y si toca el borde.
function grupos(cumple) {
  const et = new Int32Array(N), tam = [0], borde = [true];
  for (let i = 0; i < N; i++) {
    if (et[i] || !cumple(i)) continue;
    const id = tam.length, pila = [i]; let n = 0, toca = false;
    et[i] = id;
    while (pila.length) {
      const p = pila.pop(), x = p % LADO, y = p / LADO | 0; n++;
      if (!x || !y || x === LADO - 1 || y === LADO - 1) toca = true;
      for (const q of [x ? p - 1 : -1, x < LADO - 1 ? p + 1 : -1, p - LADO, p + LADO])
        if (q >= 0 && q < N && !et[q] && cumple(q)) { et[q] = id; pila.push(q); }
    }
    tam.push(n); borde.push(toca);
  }
  return { et, tam, borde };
}
function ensanchar(m, r) {
  const s = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (m[i]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = i % LADO + dx, y = (i / LADO | 0) + dy;
    if (x >= 0 && x < LADO && y >= 0 && y < LADO) s[y * LADO + x] = 1;
  }
  return s;
}

// Quita islas de sábana o piso y tapa huecos y mordidas. Conserva varias piezas: un par de zapatos puede ser dos.
function arreglar(a, w, h) {
  const g = new Float32Array(N);
  for (let i = 0; i < N; i++) g[i] = a[Math.min(h - 1, ((i / LADO | 0) + .5) / LADO * h | 0) * w + Math.min(w - 1, (i % LADO + .5) / LADO * w | 0)];
  const p = grupos(i => g[i] >= .5), mayor = Math.max(...p.tam);
  const m = Uint8Array.from(p.et, e => e && p.tam[e] >= mayor * .08 ? 1 : 0);
  const cerrado = ensanchar(m, 4), abierto = ensanchar(cerrado.map(v => 1 - v), 4);
  const hueco = grupos(i => !m[i]);
  const tapar = new Float32Array(N);
  for (let i = 0; i < N; i++) if (!m[i]) {
    const interior = !hueco.borde[hueco.et[i]] && hueco.tam[hueco.et[i]] < mayor * .015;
    if (interior || (!abierto[i] && g[i] > .05)) tapar[i] = 1;
  }
  const cerca = ensanchar(m, 3), t = mascara(w, h, tapar, [0, 0, w, h]);
  for (let i = 0; i < a.length; i++) {
    const c = ((i / w | 0) / h * LADO | 0) * LADO + ((i % w) / w * LADO | 0);
    a[i] = cerca[c] ? Math.max(a[i], t[i]) : 0;
  }
  return a;
}

const abrirModelo = () => sesion ??= cargarModelo().catch(err => { sesion = null; throw err; });

onmessage = async ({ data: { id, foto, calentar } }) => {
  if (calentar) return abrirModelo().catch(() => {}); // si falla, se reintenta y se avisa al llegar la foto
  try {
    const img = await createImageBitmap(foto, { imageOrientation: 'from-image' });
    const e = Math.min(1, MAX / Math.max(img.width, img.height));
    let [c, x] = lienzo(Math.round(img.width * e), Math.round(img.height * e));
    x.drawImage(img, 0, 0, c.width, c.height);
    const enviarEntera = async () => postMessage({ id, entera: await c.convertToBlob({ type: 'image/webp', quality: .85 }) });
    await enviarEntera(); // va primero: si el recorte falla, la foto no se pierde

    const s = await abrirModelo();
    postMessage({ id, recortando: true });

    // Primera pasada. Si no ve nada en el centro, prueba con aire alrededor y con la foto girada.
    const probar = async (c, f) => {
      const p = conAire(c), caja = [-f * c.width, -f * c.height, (1 + 2 * f) * c.width, (1 + 2 * f) * c.height], y = await inferir(s, p, caja);
      return { c, p, caja, y, n: nota(y) };
    };
    const aire = [() => probar(c, .08), () => probar(c, .2)], giro = [async () => {
      const [u, v] = [await probar(girar(c, 270), 0), await probar(girar(c, 90), 0)]; // el modelo ve mejor la ropa derecha que de cabeza
      return u.n > v.n ? u : v;
    }];
    let r = await probar(c, 0);
    for (const intento of c.width > c.height ? [...giro, ...aire] : [...aire, ...giro]) {
      if (r.n >= .3) break;
      const otro = await intento();
      if (otro.n > r.n) r = otro;
    }
    if (r.c !== c) { c = r.c; await enviarEntera(); }
    const { p, caja, y } = r;
    const w = c.width, h = c.height, a = mascara(w, h, y, caja);

    // Segunda pasada, de cerca: más detalle en bordes, mangas y cordones.
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < a.length; i++) if (a[i] > .4) { const px = i % w, py = i / w | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    if (x1 <= x0) throw new Error('No se encontró una prenda en la foto');
    x0 -= w * .08; y0 -= h * .08; x1 += w * .08; y1 += h * .08;
    if (!caja[0]) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1); }
    const cerca = [x0, y0, x1 - x0, y1 - y0];
    const im = c.getContext('2d').getImageData(0, 0, w, h), px = [], paso = Math.max(1, Math.floor(w * h / 20000));
    const prenda = [], fondo = [];
    for (let i = 0; i < a.length; i += paso) {
      const px = i % w, py = i / w | 0;
      if (px < x0 || px > x1 || py < y0 || py > y1) continue;
      if (a[i] > .8) prenda.push([...im.data.subarray(i * 4, i * 4 + 3)]); else if (a[i] < .1) fondo.push([...im.data.subarray(i * 4, i * 4 + 3)]);
    }
    const tono = contraste(prenda, fondo), parecidos = tono.k > 1.5;
    const b = mascara(w, h, await inferir(s, p, cerca, parecidos && tono), cerca);
    let ambos = 0, alguno = 0;
    for (let i = 0; i < a.length; i++) { const p = a[i] > .5, q = b[i] > .5; ambos += p && q; alguno += p || q; }
    // Si las dos pasadas no se parecen, la de cerca se perdió y vale la primera.
    const deAcuerdo = ambos / alguno > .7;
    for (let i = 0; i < a.length; i++) {
      const media = (a[i] + b[i]) / 2; // con prenda y fondo parecidos, lo que solo ve una pasada suele ser fondo
      const v = !deAcuerdo ? a[i] : parecidos ? media : Math.max(b[i], media);
      a[i] = Math.min(1, Math.max(0, (v - .3) / .4));
    }
    arreglar(a, w, h);

    x0 = w; y0 = h; x1 = 0; y1 = 0;
    for (let i = 0; i < a.length; i++) {
      im.data[i * 4 + 3] = a[i] * 255;
      if (a[i] > .5) { const p = i % w, q = i / w | 0; x0 = Math.min(x0, p); x1 = Math.max(x1, p); y0 = Math.min(y0, q); y1 = Math.max(y1, q); }
      if (i % paso === 0 && a[i] > .95) px.push(im.data[i * 4], im.data[i * 4 + 1], im.data[i * 4 + 2]);
    }
    if (x1 <= x0) throw new Error('No se encontró una prenda en la foto');
    x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(w, x1 + 5); y1 = Math.min(h, y1 + 5);
    const [cf, xr] = lienzo(x1 - x0, y1 - y0);
    xr.putImageData(im, -x0, -y0);
    postMessage({ id, recorte: await cf.convertToBlob({ type: 'image/webp', quality: .85 }), lugar: [x0, y0], colores: paleta(px) });
  } catch (err) {
    postMessage({ id, error: err.message });
  }
};
