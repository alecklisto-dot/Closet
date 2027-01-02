// Lo que cambia cuando Clóset corre como app de Android (carpeta apk/). En la web, NATIVO es false y nada de esto se usa.
const cap = self.Capacitor;
export const NATIVO = !!cap?.isNativePlatform?.();
export const llamar = (plugin, metodo, datos = {}) => cap.nativePromise(plugin, metodo, datos);
export const escuchar = (plugin, eventName, fn) => cap.nativeCallback(plugin, 'addListener', { eventName }, fn);

const PARTE = 1e6; // letras por mensaje: una copia con muchas fotos no cabe en uno solo
export async function guardarCopia(nombre, texto) {
  for (let i = 0; i < texto.length; i += PARTE) await llamar('Closet', 'guardarCopia', { nombre, datos: texto.slice(i, i + PARTE), inicio: i === 0, fin: i + PARTE >= texto.length });
}

const API = 'https://api.github.com/repos/alecklisto-dot/Closet/releases/latest';
export async function publicada() {
  const r = await fetch(API, { signal: AbortSignal.timeout(10000) }).catch(() => { throw new Error('revisa tu conexión e intenta de nuevo.'); });
  if (!r.ok) throw new Error('GitHub no respondió. Intenta más tarde.');
  return +((await r.json()).tag_name.match(/^v1\.0\.(\d+)$/)?.[1] ?? 0);
}
