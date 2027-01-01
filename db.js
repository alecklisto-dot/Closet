// Todo vive en IndexedDB, en el celular. Almacenes: prendas, usos (por fecha), refs y ajustes.
const abierta = new Promise((si, no) => {
  const r = indexedDB.open('closet', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('prendas', { keyPath: 'id' });
    r.result.createObjectStore('usos', { keyPath: 'fecha' });
    r.result.createObjectStore('refs', { keyPath: 'id' });
    r.result.createObjectStore('ajustes', { keyPath: 'id' });
  };
  r.onsuccess = () => si(r.result);
  r.onerror = () => no(r.error);
});

async function tx(almacenes, modo, fn) {
  const db = await abierta;
  return new Promise((si, no) => {
    const t = db.transaction(almacenes, modo);
    const r = fn(t);
    t.oncomplete = () => si(r?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const todo = a => tx(a, 'readonly', t => t.objectStore(a).getAll());
export const leer = (a, id) => tx(a, 'readonly', t => t.objectStore(a).get(id));
export const poner = (a, v) => tx(a, 'readwrite', t => t.objectStore(a).put(v));
export const borrar = (a, id) => tx(a, 'readwrite', t => t.objectStore(a).delete(id));
// Quita la prenda y también sus marcas del calendario, todo en un solo paso.
export const borrarPrenda = (id, usos) => tx(['prendas', 'usos'], 'readwrite', t => {
  t.objectStore('prendas').delete(id);
  for (const u of usos.filter(u => u.prendas.includes(id))) {
    const prendas = u.prendas.filter(x => x !== id);
    const outfits = u.outfits?.map(o => ({ ...o, prendas: o.prendas.filter(x => x !== id) })).filter(o => o.prendas.length);
    prendas.length ? t.objectStore('usos').put({ ...u, prendas, outfits }) : t.objectStore('usos').delete(u.fecha);
  }
});
// Guarda todo o nada, para que un respaldo a medias no deje el clóset roto.
export const ponerVarios = grupos => tx(Object.keys(grupos), 'readwrite', t => {
  for (const [a, lista] of Object.entries(grupos)) for (const v of lista) t.objectStore(a).put(v);
});
