import * as ort from './vendor/ort.wasm.min.mjs';
import { paleta } from './reglas.js';

ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1; // un hosting gratuito no da las cabeceras que piden los hilos
const LADO = 320, MAX = 1000;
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

// Quita islas sueltas de sábana o piso. Conserva varias piezas: un par de zapatos puede ser dos.
function limpiar(m) {
  const visto = new Int32Array(m.length), tam = [0];
  for (let i = 0; i < m.length; i++) {
    if (visto[i] || m[i] < .5) continue;
    const id = tam.length, pila = [i]; let n = 0;
    visto[i] = id;
    while (pila.length) {
      const p = pila.pop(), x = p % LADO; n++;
      for (const q of [x && p - 1, x < LADO - 1 && p + 1, p - LADO, p + LADO])
        if (q !== false && q >= 0 && q < m.length && !visto[q] && m[q] >= .5) { visto[q] = id; pila.push(q); }
    }
    tam.push(n);
  }
  const min = Math.max(...tam) * .08, queda = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) if (visto[i] && tam[visto[i]] >= min)
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = i % LADO + dx, y = (i / LADO | 0) + dy;
      if (x >= 0 && x < LADO && y >= 0 && y < LADO) queda[y * LADO + x] = 1;
    }
  return m.map((v, i) => queda[i] ? v : 0);
}

onmessage = async ({ data: { id, foto } }) => {
  try {
    const img = await createImageBitmap(foto, { imageOrientation: 'from-image' });
    const e = Math.min(1, MAX / Math.max(img.width, img.height));
    const w = Math.round(img.width * e), h = Math.round(img.height * e);
    const [c, x] = lienzo(w, h);
    x.drawImage(img, 0, 0, w, h);
    // La foto entera va primero: si el recorte falla, no se pierde.
    postMessage({ id, entera: await c.convertToBlob({ type: 'image/webp', quality: .85 }) });

    sesion ??= cargarModelo().catch(err => { sesion = null; throw err; });
    const s = await sesion;
    postMessage({ id, recortando: true });
    const [, xp] = lienzo(LADO, LADO);
    xp.drawImage(img, 0, 0, LADO, LADO);
    const d = xp.getImageData(0, 0, LADO, LADO).data, N = LADO * LADO;
    let max = 1;
    for (let i = 0; i < d.length; i++) if (i % 4 < 3 && d[i] > max) max = d[i];
    const t = new Float32Array(N * 3), media = [.485, .456, .406], desv = [.229, .224, .225];
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) t[k * N + i] = (d[i * 4 + k] / max - media[k]) / desv[k];
    const sal = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, LADO, LADO]) });
    const y = sal[s.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
    // Sube el contraste del borde: lo muy dudoso se va y lo casi seguro queda sólido.
    const m = limpiar(Float32Array.from({ length: N }, (_, i) => Math.min(1, Math.max(0, ((y[i] - lo) / (hi - lo || 1) - .3) / .4))));

    const [cm, xm] = lienzo(LADO, LADO), im = xm.createImageData(LADO, LADO);
    let x0 = LADO, y0 = LADO, x1 = 0, y1 = 0;
    for (let i = 0; i < N; i++) {
      im.data[i * 4 + 3] = m[i] * 255;
      if (m[i] > .5) { const a = i % LADO, b = i / LADO | 0; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
    }
    if (x1 <= x0) throw new Error('No se encontró una prenda en la foto');
    xm.putImageData(im, 0, 0);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(cm, 0, 0, w, h);
    const rx = Math.max(0, (x0 - 2) / LADO * w | 0), ry = Math.max(0, (y0 - 2) / LADO * h | 0);
    const rw = Math.min(w, Math.ceil((x1 + 3) / LADO * w)) - rx, rh = Math.min(h, Math.ceil((y1 + 3) / LADO * h)) - ry;
    const [cf, xf] = lienzo(rw, rh);
    xf.drawImage(c, -rx, -ry);

    const p = xf.getImageData(0, 0, rw, rh).data, px = [], paso = Math.max(1, Math.floor(rw * rh / 6000));
    for (let i = 0; i < rw * rh; i += paso) if (p[i * 4 + 3] > 240) px.push(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
    postMessage({ id, recorte: await cf.convertToBlob({ type: 'image/webp', quality: .85 }), colores: paleta(px) });
  } catch (err) {
    postMessage({ id, error: err.message });
  }
};
