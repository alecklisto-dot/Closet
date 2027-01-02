import * as db from './db.js';
import { NATIVO, escuchar, guardarCopia, llamar, publicada } from './nativo.js';
import {
  COLORES, LUGARES, NOMBRE_LUGAR, PATRONES, TIPOS, activas, alternativas, apartada, armar, busquedaPinterest, cambiar, claveDe, complementos, completaEl, descansaHasta,
  describir, fechaLocal, fechasDe, lab, limpia, nombreColor, outfitsDe, piezasDe, puestas, registroDe, repartir, replicar, usosMax, usosSinLavar,
} from './reglas.js';

const $ = s => document.querySelector(s);
const e = { tab: 'hoy', ocasion: 'casual', clima: null, tiempo: null, prendas: [], usos: [], refs: [], vistos: new Set(), outfits: null, falta: [], filtro: 'todo', mes: null, busca: '' };
const hoy = () => fechaLocal();
const mayus = s => s[0].toUpperCase() + s.slice(1);
const fechaBonita = (f, op = { weekday: 'long', day: 'numeric', month: 'long' }) => { const [a, m, d] = f.split('-'); return new Date(a, m - 1, d).toLocaleDateString('es', op); };
const corta = f => fechaBonita(f, { weekday: 'short', day: 'numeric', month: 'short' });
const lista = xs => new Intl.ListFormat('es').format(xs);

function h(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'color') n.style.background = v;
    else if (k === 'style') n.style.cssText = v; // la política de seguridad bloquea el atributo
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...hijos.flat(3).filter(x => x !== null && x !== undefined && x !== false));
  return n;
}
const boton = (texto, onclick, clase = '', mas = {}) => h('button', { type: 'button', class: 'boton ' + clase, onclick, ...mas }, texto);

const urls = new WeakMap();
const url = blob => { if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob); };

// ---------- Sonidos y tema ----------

const VOLUMEN = { toque: .25, foto: .5, listo: .45, brillo: .55, error: .4, pestana: .5 };
let audio;
const clips = {};
async function sonido(cual) {
  if (!cual || localStorage.sonido === 'no') return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') await audio.resume();
    clips[cual] ??= fetch(`sonidos/${cual}.${cual === 'pestana' ? 'ogg' : 'mp3'}`).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b));
    const f = audio.createBufferSource(), g = audio.createGain();
    f.buffer = await clips[cual]; g.gain.value = VOLUMEN[cual];
    f.connect(g).connect(audio.destination); f.start();
  } catch (err) { delete clips[cual]; console.warn('Sonido no disponible', err); }
}
// Tras deslizar o mantener presionado, el clic que llega al levantar el dedo no debe abrir nada.
let ignorarClic = false;
document.addEventListener('pointerdown', () => ignorarClic = false, true);
document.addEventListener('pointerup', () => setTimeout(() => ignorarClic = false, 300), true); // el clic llega enseguida; uno posterior ya es otro
document.addEventListener('click', ev => {
  if (ignorarClic) { ignorarClic = false; ev.preventDefault(); ev.stopImmediatePropagation(); return; }
  if (ev.target.closest('button, a, select, input') && !ev.target.closest('#nav')) sonido('toque');
}, true);

function aplicarTema() {
  const t = localStorage.tema ?? 'auto';
  document.documentElement.dataset.tema = t;
  const oscuro = t === 'oscuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]').content = oscuro ? '#161616' : '#ffffff';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);

let reloj;
function avisar(texto, son = 'listo') {
  sonido(son);
  // Un <dialog> abierto tapa lo de afuera: el aviso se muda adentro.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append($('#aviso'));
  $('#aviso').textContent = texto; $('#aviso').classList.add('ver');
  clearTimeout(reloj); reloj = setTimeout(() => $('#aviso').classList.remove('ver'), 3500);
}
const intentar = fn => async (...a) => { try { return await fn(...a); } catch (err) { console.error(err); avisar(err.name === 'QuotaExceededError' ? 'No hay espacio en el celular para guardar. Libera espacio e intenta otra vez.' : 'No se pudo completar: ' + err.message, 'error'); } };

function hoja(titulo, { corto = false, alCerrar } = {}) {
  const cuerpo = h('div');
  const d = h('dialog', { class: corto ? 'corto' : '', 'aria-label': titulo },
    h('header', {}, h('h2', {}, titulo), h('button', { type: 'button', class: 'enlace', onclick: () => d.close() }, 'Cerrar')), cuerpo);
  d.addEventListener('close', () => { if (d.contains($('#aviso'))) document.body.append($('#aviso')); d.remove(); alCerrar?.(); });
  document.body.append(d); d.showModal();
  return { cuerpo, cerrar: () => d.close(), poner: (...x) => cuerpo.replaceChildren(...x.flat(3).filter(Boolean)) };
}
// Para lo que no se puede deshacer: se llena mientras lo mantienes presionado y soltar antes lo cancela.
function mantener(texto, listo) {
  let espera;
  const b = boton(texto, ev => ev.detail || listo(), 'ancho peligro mantener'); // sin detail, el clic viene de un lector de pantalla
  const parar = () => { clearTimeout(espera); espera = null; b.classList.remove('llenando'); };
  const empezar = () => { if (espera) return; b.classList.add('llenando'); espera = setTimeout(() => { parar(); listo(); }, 900); };
  const tecla = ev => [' ', 'Enter'].includes(ev.key) && (ev.preventDefault(), true);
  b.addEventListener('pointerdown', ev => ev.button || empezar());
  for (const t of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(t, parar);
  b.addEventListener('keydown', ev => tecla(ev) && !ev.repeat && empezar());
  b.addEventListener('keyup', ev => tecla(ev) && parar());
  b.addEventListener('contextmenu', ev => ev.preventDefault());
  return b;
}
// Devuelve el valor elegido, o null si cierra sin elegir.
const preguntar = (titulo, texto, opciones) => new Promise(si => {
  let r = null;
  const s = hoja(titulo, { corto: true, alCerrar: () => si(r) });
  s.poner(h('p', {}, texto), h('div', { class: 'pila' }, opciones.map(([t, v, c]) => { const elegir = () => { r = v; s.cerrar(); }; return c === 'mantener' ? mantener(t, elegir) : boton(t, elegir, 'ancho ' + (c ?? '')); })));
});

function chips(titulo, opciones, valor, alElegir) {
  const f = h('fieldset', { class: 'chips' }, titulo && h('legend', {}, titulo));
  for (const [v, t] of opciones) f.append(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === valor), onclick: ev => {
    f.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === ev.currentTarget)));
    alElegir(v);
  } }, t));
  return f;
}
const OCASIONES = [['casual', 'Casual'], ['formal', 'Formal'], ['deporte', 'Deporte']];
const CLIMAS = [['calor', 'Calor'], ['templado', 'Templado'], ['frio', 'Frío']];
// Puestas totales que aguanta: 1 es no repetir, 0 es sin límite.
const REPETIR = [[1, 'No repetir'], [2, '1 vez más'], [3, '2 veces más'], [4, '3 veces más'], [0, 'Sin límite']];
const CORTES = [['ajustado', 'Ajustado'], ['normal', 'Normal'], ['ancho', 'Ancho']];

async function cargar() {
  [e.prendas, e.usos, e.refs] = await Promise.all(['prendas', 'usos', 'refs'].map(db.todo));
  e.prendas.sort((a, b) => b.creada - a.creada); e.refs.sort((a, b) => b.creada - a.creada);
  // Cada cambio en la ropa puede adelantar o atrasar el aviso. La fecha queda guardada para que sw.js la lea con la app cerrada.
  for (const r of e.refs.filter(r => r.avisar)) {
    const lista = completaEl(replicar(r, ctx())) ?? hoy();
    if (r.lista !== lista && !(r.lista <= hoy() && lista <= hoy())) { Object.assign(r, { lista, notificada: false }); await db.poner('refs', r); }
  }
  if (NATIVO) compartirDia().catch(console.error);
}
// El outfit de hoy, en pequeño, para la app Resumen diario; y las fechas de las referencias que esperan, para avisar con la app cerrada.
async function compartirDia() {
  llamar('Closet', 'referencias', { fechas: JSON.stringify(Object.fromEntries(e.refs.filter(r => r.avisar).map(r => [r.id, r.lista]))) });
  const puesto = outfitsDia(hoy()).at(-1)?.prendas.map(x => x.id ? x : buscar(x)).filter(Boolean) ?? [];
  const prendas = await Promise.all(puesto.map(async p => ({ nombre: describir(p), lugar: TIPOS[p.tipo]?.lugar, foto: await aTexto(await miniatura(p.foto)) })));
  await llamar('Closet', 'compartirDia', { texto: JSON.stringify({ fecha: hoy(), prendas }) });
}
async function miniatura(foto) {
  const i = await createImageBitmap(foto), k = Math.min(1, 240 / Math.max(i.width, i.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(i.width * k)), Math.max(1, Math.round(i.height * k)));
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); i.close();
  return c.convertToBlob({ type: 'image/webp', quality: .8 });
}
async function cambio() { await cargar(); e.outfits = null; e.vistos.clear(); pintar(); }
const buscar = id => e.prendas.find(p => p.id === id);
const outfitsDia = f => outfitsDe(e.usos.find(u => u.fecha === f), e.prendas);
const usoDe = f => e.usos.find(u => u.fecha === f)?.prendas.map(buscar).filter(Boolean) ?? [];
const clima = () => e.clima ?? e.tiempo?.clase ?? 'templado';
const ctx = () => ({ closet: e.prendas, usos: e.usos, hoy: hoy(), ocasion: e.ocasion, clima: clima(), refs: e.refs });
// Prendas de un lugar que hoy no están disponibles o se están lavando: si faltan por eso, no es que no las tenga.
const apartadas = l => activas(e.prendas).filter(p => apartada(p, hoy()) && (!l || TIPOS[p.tipo].lugar === l || (l === 'capa' && TIPOS[p.tipo].nivel > 0)));
const textoFalta = falta => `Para ${e.ocasion} con este clima ${falta.some(l => apartadas(l).length) ? 'no tienes disponible' : 'te falta'}: ${lista(falta.map(l => NOMBRE_LUGAR[l]))}.`;
const guardarDia = (fecha, outfits) => { const r = registroDe(fecha, outfits); return r.prendas.length ? db.poner('usos', r) : db.borrar('usos', fecha); };
const nombreOutfit = (o, i) => `Outfit ${i + 1}${o.ocasion ? ', ' + o.ocasion : ''}`;

// La muestra de color dibuja las rayas o los cuadros con sus dos colores.
function tela({ colores: [a, b], patron }) {
  if (!b || !['rayas', 'cuadros'].includes(patron)) return a;
  const rayas = g => `repeating-linear-gradient(${g}deg, ${b} 0 4px, ${patron === 'rayas' ? a : 'transparent'} 4px 11px)`;
  return patron === 'rayas' ? rayas(90) : `${rayas(90)}, ${rayas(0)}, ${a}`;
}

function mini(p, onclick, mas = {}) {
  const hasta = descansaHasta(p, e.usos, hoy());
  const fuera = p.noDisponible === hoy();
  const estado = p.pendiente ? 'Pendiente' : fuera ? 'Hoy no' : hasta ? 'Libre ' + fechaBonita(hasta, { day: 'numeric', month: 'short' }) : '';
  const nombre = p.pendiente ? 'Prenda pendiente' : mayus(describir(p));
  return h(onclick ? 'button' : 'div', { type: onclick && 'button', class: 'prenda', 'data-prenda': p.id, onclick, 'aria-label': nombre + (fuera ? ', no disponible hoy' : '') + (hasta ? ', en lavado hasta ' + corta(hasta) : ''), ...mas },
    h('img', { src: url(p.foto), alt: '', loading: 'lazy' }), estado && h('span', {}, estado));
}

// ---------- Outfit ----------

const listaComplementos = cs => cs.length > 0 && h('ul', { class: 'complementos', 'aria-label': 'Complementos' }, cs.map(c => h('li', {}, h('i', { color: c.hex }), h('span', {}, h('b', {}, `${c.que} ${c.color}`), h('small', {}, mayus(c.porque) + '.')))));
// Camisetilla, correa y medias para lo que ya se puso.
const complementosDe = (ps, ocasion) => listaComplementos(complementos(repartir(ps.filter(p => !p.pendiente)), ocasion));
// Los outfits de un día, cada uno con sus complementos y su botón para corregirlo.
const verOutfits = (f, clase, corregir = i => editarOutfit(f, i)) => outfitsDia(f).map((o, i, todos) => {
  const ps = o.prendas.map(buscar).filter(Boolean), nombre = nombreOutfit(o, i);
  return h('section', { class: 'pila', 'aria-label': nombre }, todos.length > 1 && h('h3', {}, nombre), h('div', { class: clase }, ps.map(p => mini(p, () => verPrenda(p)))), complementosDe(ps, o.ocasion),
    h('button', { type: 'button', class: 'enlace', 'aria-label': `Corregir ${nombre}`, onclick: () => corregir(i) }, 'Corregir'));
});

// armando: empieza vacía y cada lugar se toca para escoger la prenda.
function tarjeta(o, { alCambiar, alUsar, alApartar, armando }) {
  const t = h('article', { class: 'outfit' });
  const elegir = l => elegirPieza(o, l, n => { o = n; alCambiar?.(n); pintarT(); t.querySelector('.pieza.' + l)?.focus(); }, armando);
  const pintarT = () => {
    const mesa = h('div', { class: 'mesa' + (o.piezas.capa ? ' con-capa' : '') });
    for (const l of LUGARES) {
      const p = o.piezas[l];
      if (p) mesa.append(h('button', { type: 'button', class: 'pieza ' + l, 'aria-label': `Cambiar ${describir(p)}`, onclick: () => elegir(l) }, h('img', { src: url(p.foto), alt: describir(p) })));
      else if (l !== 'capa' && armando) mesa.append(h('button', { type: 'button', class: 'pieza vacia ' + l, onclick: () => elegir(l) }, 'Elegir ' + NOMBRE_LUGAR[l]));
      else if (l !== 'capa') mesa.append(h('div', { class: 'pieza vacia ' + l }, 'Falta: ' + NOMBRE_LUGAR[l]));
    }
    const piezas = piezasDe(o), falta = armando ? LUGARES.filter(l => l !== 'capa' && !o.piezas[l]) : [];
    const capa = o.piezas.arriba && !o.piezas.capa && h('button', { type: 'button', class: 'enlace', onclick: () => elegir('capa') }, 'Agregar una capa encima');
    if (falta.length) return t.replaceChildren(...[mesa, h('p', { role: 'status' }, piezas.length ? `Falta elegir: ${lista(falta.map(l => NOMBRE_LUGAR[l]))}.` : 'Empieza por la prenda que quieras.'), capa].filter(Boolean));
    t.replaceChildren(...[mesa,
      h('div', { class: 'muestras' }, piezas.map(p => h('div', { class: 'muestra' }, h('i', { color: tela(p) }), mayus(describir(p))))),
      o.colores && h('details', { class: 'porque' }, h('summary', {}, o.colores.paleta), o.colores.razones.map(x => h('p', {}, mayus(x)))),
      ...o.avisos.map(a => h('p', { class: 'alerta' }, `${mayus(describir(buscar(a.id)))} no está disponible hasta el ${corta(a.hasta)}.`)),
      ...(o.notas ?? []).map(notaRef),
      listaComplementos(o.complementos),
      h('p', { class: 'nota' }, 'Accesorio: ' + o.accesorio + '.'),
      boton('Me lo pongo', intentar(async () => { if (await ponerse(piezas, o.ocasion)) alUsar?.(); }), 'fuerte ancho'),
      capa,
      !armando && h('button', { type: 'button', class: 'enlace', onclick: intentar(async () => {
        const p = await preguntar('¿Qué prenda no está disponible?', 'Hoy no la vuelvo a sugerir. Mañana la tomo en cuenta otra vez.', piezas.map(p => [mayus(describir(p)), p]));
        if (!p) return;
        await apartarHoy(p); alApartar?.(p); avisar(`Hoy no sugiero tu ${describir(p)}.`);
      }) }, 'Una prenda no está disponible')].filter(Boolean));
  };
  pintarT();
  return t;
}

// La luz del fondo toma los colores de estas prendas; si todas son blancas, negras o grises, el amarillo de la app.
// La mesa queda gris para no alterar la ropa.
function alumbrar(ps) {
  const croma = c => Math.hypot(...lab(c).slice(1));
  const [a = '#ffd21f', b = a] = ps.flatMap(p => p.colores.slice(0, 1)).filter(c => croma(c) > 8).sort((x, y) => croma(y) - croma(x));
  document.documentElement.style.setProperty('--luz1', a);
  document.documentElement.style.setProperty('--luz2', b);
}

function notaRef(n) {
  const quiere = n.pieza && describir(n.pieza);
  const texto = n.clase === 'falta' ? (quiere ? `La referencia lleva ${quiere} y no tienes nada parecido.` : `${apartadas(n.lugar).length ? 'Hoy no tienes disponible' : 'Te falta registrar'}: ${NOMBRE_LUGAR[n.lugar]}.`)
    : `La referencia lleva ${quiere}. Lo más parecido que tienes: ${describir(n.prenda)}.`;
  return h('p', {}, texto);
}

function crearOutfit() {
  const s = hoja('Armar un outfit');
  s.poner(tarjeta({ piezas: {}, avisos: [], ocasion: e.ocasion }, { armando: true, alUsar: s.cerrar }));
}

function elegirPieza(o, lugar, listo, armando) {
  const s = hoja(lugar === 'capa' ? 'Capa encima' : (o.piezas[lugar] ? 'Cambiar ' : 'Elegir ') + NOMBRE_LUGAR[lugar]);
  const alt = alternativas(o, lugar, o.notas ? { ...ctx(), ocasion: null, clima: null, todas: true } : { ...ctx(), ocasion: o.ocasion, ...(armando && { todas: true, closet: e.prendas.filter(p => p.noDisponible !== hoy()) }) });
  const mejores = armando && piezasDe(o).some(p => p !== o.piezas[lugar]) ? alt.filter(a => !a.hasta && !a.choca).slice(0, 3) : [], resto = alt.filter(a => !mejores.includes(a));
  const rejilla = as => h('div', { class: 'rejilla' }, as.map(a => mini(a.prenda, () => poner(a.prenda))));
  const poner = p => { s.cerrar(); listo({ ...cambiar(o, lugar, p, { ...ctx(), ocasion: o.ocasion }), notas: o.notas?.filter(n => n.lugar !== lugar) }); };
  s.poner(
    alt.length ? h('p', { class: 'nota' }, 'Primero las que mejor combinan. Las que tienen fecha todavía no están disponibles.') : h('p', {}, lugar === 'capa' ? 'No tienes otra prenda disponible que vaya encima de esta.' : 'No tienes otra disponible que sirva para este clima y ocasión.'),
    mejores.length > 0 && [h('h3', {}, 'Las que mejor combinan'), rejilla(mejores), resto.length > 0 && h('h3', {}, 'Las demás')],
    resto.length > 0 && rejilla(resto),
    lugar === 'capa' && o.piezas.capa && boton('Quitar la capa', () => poner(undefined), 'ancho'));
}

async function ponerse(piezas, ocasion) {
  const f = hoy(), ya = outfitsDia(f), nuevo = { ocasion, prendas: piezas.map(p => p.id) };
  let i = 0; // en qué lugar del día queda; si el único anotado cabe entero en este, lo completa sin preguntar
  if (ya.length > 1 || ya[0]?.prendas.some(id => !nuevo.prendas.includes(id))) {
    i = await preguntar('Hoy ya tienes algo marcado', `Marcaste ${lista(usoDe(f).map(p => p.pendiente ? 'una prenda pendiente' : describir(p)))}. ¿Qué hacemos?`,
      [...ya.map((o, j) => [ya.length > 1 ? `Cambiar el ${nombreOutfit(o, j).toLowerCase()}` : 'Cambiarlo por este outfit', j]), [`Sumarlo como outfit ${ya.length + 1}`, ya.length, 'fuerte']]);
    if (i === null) return false;
  }
  await guardarDia(f, Object.assign([...ya], { [i]: nuevo }));
  e.masIdeas = false;
  await cambio(); scrollTo(0, 0); avisar('Anotado en el calendario de hoy.', 'brillo');
  return true;
}

// quedan: outfits que siguen en pantalla; se completa hasta 3.
function generar(quedan = []) {
  const n = 3 - quedan.length, r = armar({ ...ctx(), vistos: e.vistos, n });
  if (n && !r.outfits.length && e.vistos.size) { e.vistos = new Set(quedan.map(claveDe)); Object.assign(r, armar({ ...ctx(), vistos: e.vistos, n })); avisar('Ya viste todas las combinaciones. Empezamos otra vez.', null); }
  r.outfits.forEach(o => e.vistos.add(claveDe(o)));
  e.outfits = [...quedan, ...r.outfits]; e.falta = r.falta;
}
const verOtros = () => { generar(); pintar(); $('#vista .carril')?.scrollTo(0, 0); };

async function apartarHoy(p) {
  await db.poner('prendas', { ...buscar(p.id), noDisponible: hoy() });
  await cargar();
  if (e.outfits) generar(e.outfits.filter(o => !piezasDe(o).some(x => x.id === p.id)));
  pintar();
}

// ---------- Lavado ----------

const lavar = async ps => { await db.ponerVarios({ prendas: ps.map(p => ({ ...buscar(p.id), lavando: hoy() })) }); await cambio(); };
// Quita el lavado y la marca de "hoy no".
const fuera = p => !!descansaHasta(p, e.usos, hoy()) || p.noDisponible === hoy();
const liberar = async ps => {
  await db.ponerVarios({ prendas: ps.map(({ id }) => { const p = buscar(id); return { ...(descansaHasta(p, e.usos, hoy()) ? limpia(p, e.usos, hoy()) : p), noDisponible: undefined }; }) });
  await cambio(); avisar(ps.length === 1 ? `Tu ${describir(ps[0])} ya está disponible.` : `${ps.length} prendas disponibles otra vez.`);
};

// Hoja para tocar varias prendas y guardarlas de una vez.
function elegirVarias(titulo, nota, ps, marcada, guardar) {
  const s = hoja(titulo), ids = new Set(ps.filter(marcada).map(p => p.id));
  const b = boton('', intentar(async () => { await guardar(ps.filter(p => ids.has(p.id))); s.cerrar(); }), 'fuerte ancho');
  const contar = () => { b.textContent = `Guardar (${ids.size})`; b.disabled = !ids.size; };
  contar();
  s.poner(h('p', {}, nota), b, h('div', { class: 'rejilla' }, ps.map(p => mini(p, ev => {
    ids.has(p.id) ? ids.delete(p.id) : ids.add(p.id); ev.currentTarget.setAttribute('aria-pressed', String(ids.has(p.id))); contar();
  }, { 'aria-pressed': String(ids.has(p.id)) }))));
}
function lavarRopa() {
  const usada = p => usosSinLavar(p, e.usos, hoy()).length > 0;
  elegirVarias('Poner a lavar', 'Son las que aún aguantan otra puesta. Vienen marcadas las que ya usaste, menos los zapatos.', activas(e.prendas).filter(p => !descansaHasta(p, e.usos, hoy())).sort((a, b) => usada(b) - usada(a)),
    p => usada(p) && TIPOS[p.tipo].lugar !== 'pies', async v => { await lavar(v); avisar('En lavado. Vuelven en 7 días, o antes si las marcas disponibles.'); });
}
const devolverRopa = () => elegirVarias('Ya está disponible', 'Toca las que ya puedes volver a usar.', activas(e.prendas).filter(fuera), () => false, liberar);

// ---------- Mimimi ----------

const FRASES = ['Hoy te ves bien. Con esto, mejor.', 'La belleza también es constancia: por eso no repites camiseta.', '¿Dudas entre dos? Elige con el que camines más derecho.', 'Cuida los zapatos. Todo el mundo los mira.', 'Lo simple, bien puesto, siempre gana.', 'Tres opciones y las tres te quedan. Naturalmente.'];
const POSES = ['normal', 'guino', 'feliz'];
let frase = Math.floor(Date.now() / 864e5);
// Gestos: normal, guino, feliz, piensa.
const mimimi = gesto => h('img', { src: `mimimi/${gesto}.webp`, alt: '' });
function dice(texto, gesto = 'normal') {
  const globo = h('p', {}, texto), cara = h('button', { type: 'button', 'aria-label': 'Mimimi. Toca para que diga otra cosa.', onclick: () => {
    globo.textContent = FRASES[++frase % FRASES.length]; cara.replaceChildren(mimimi(POSES[frase % 3])); sonido('brillo');
  } }, mimimi(gesto));
  return h('div', { class: 'dice' }, cara, globo);
}

const vistas = {
  hoy() {
    if (!e.outfits) generar();
    const usado = usoDe(hoy()), t = e.tiempo;
    const titulo = () => cabeza(mayus(fechaBonita(hoy(), { weekday: 'long' })), fechaBonita(hoy(), { day: 'numeric', month: 'long' }) + (t ? `, sensación de ${t.min}° a ${t.max}°${t.lluvia >= 50 ? ` y ${t.lluvia} % de probabilidad de lluvia` : ''}` : ''));
    const vestido = !e.masIdeas && outfitsDia(hoy()).some(o => ['arriba', 'abajo', 'pies'].every(l => o.prendas.some(id => TIPOS[buscar(id)?.tipo]?.lugar === l)));
    if (vestido) return [titulo(), h('div', { class: 'bloque pila' }, dice('Así se sale a la calle. ¡Naturalmente!', 'feliz'), h('h2', {}, 'Hoy llevas'), verOutfits(hoy(), 'rejilla'), boton('Ver otras ideas para hoy', () => { e.masIdeas = true; pintar(); }, 'ancho'))];
    const otra = fn => v => { fn(v); e.outfits = null; e.vistos.clear(); pintar(); };
    const hay = activas(e.prendas).length;
    return [
      titulo(),
      h('div', { class: 'bloque pila' },
        !hay ? dice('Toda belleza empieza por algo. Muéstrame tu primera prenda.') : e.falta.length ? dice('Todavía no me alcanza para un look completo, pero vamos bien.', 'piensa') : dice(FRASES[frase % FRASES.length], POSES[frase % 3]),
        usado.length > 0 && h('div', { class: 'pila' }, h('h2', {}, 'Hoy llevas'), verOutfits(hoy(), 'minis')),
        h('div', { class: 'controles' }, chips('', OCASIONES, e.ocasion, otra(v => e.ocasion = v)), chips('', CLIMAS, clima(), otra(v => e.clima = v))),
        !t && h('button', { type: 'button', class: 'enlace', onclick: intentar(pedirUbicacion) }, 'Usar el clima de donde estoy'),
        hay > 0 && e.falta.length > 0 && h('p', { class: 'alerta' }, textoFalta(e.falta)),
        apartadas().length > 0 && h('div', { class: 'pila' }, h('h3', {}, 'Hoy no están disponibles'), h('div', { class: 'minis' }, apartadas().map(p => mini(p, () => verPrenda(p))))),
        !hay && h('div', { class: 'pila' }, h('h2', {}, 'Empieza con lo que llevas puesto hoy'), h('p', {}, 'Registra una prenda de arriba, un pantalón y unos zapatos, y aquí te saldrán outfits.'), boton('Registrar una prenda', () => nuevaPrenda(), 'fuerte ancho')),
        clima() === 'frio' && e.outfits.some(o => o.piezas.arriba && TIPOS[o.piezas.arriba.tipo].nivel < 2 && !o.piezas.capa) && h('p', { class: 'alerta' }, `Hace frío y no tienes nada abrigado${apartadas('capa').length ? ' disponible' : ''} para ponerte encima.`)),
      e.outfits.length > 0 && h('div', { class: 'pila', style: 'margin-top:16px' },
        h('div', { class: 'carril', tabindex: '0', role: 'region', 'aria-label': 'Outfits sugeridos' }, e.outfits.map((o, i) => tarjeta(o, { alCambiar: n => { e.outfits[i] = n; alumbrar(piezasDe(n)); } }))),
        h('div', { class: 'bloque pila' }, boton('Ver otros 3', verOtros, 'ancho'), boton('Armar uno yo', crearOutfit, 'ancho'))),
    ];
  },

  closet() {
    const F = [['todo', 'Todo'], ['arriba', 'Arriba'], ['abajo', 'Abajo'], ['pies', 'Zapatos'], ['favorita', 'Favoritas'], ['pendiente', 'Pendientes'], ['archivada', 'Archivadas']];
    const ve = p => e.filtro === 'archivada' ? p.archivada : !p.archivada && (e.filtro === 'todo' || (['pendiente', 'favorita'].includes(e.filtro) ? p[e.filtro] : !p.pendiente && (TIPOS[p.tipo].lugar === e.filtro || (e.filtro === 'arriba' && TIPOS[p.tipo].lugar === 'capa'))));
    const ps = e.prendas.filter(ve), plano = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const rejilla = h('div', { class: 'rejilla' }), nada = h('p', { role: 'status' });
    const llenar = () => {
      const palabras = plano(e.busca).split(' ').filter(Boolean);
      const hay = ps.filter(p => { const t = plano(p.pendiente ? 'pendiente' : describir(p)); return palabras.every(q => t.includes(q)); });
      rejilla.replaceChildren(...hay.map(p => mini(p, () => p.pendiente ? formPrenda(p) : verPrenda(p))));
      nada.textContent = hay.length ? '' : ps.length ? `Nada coincide con "${e.busca}".` : 'No hay prendas aquí.';
    };
    const campo = h('input', { type: 'search', placeholder: 'Buscar: camisa azul', 'aria-label': 'Buscar en el clóset', value: e.busca, oninput: () => { e.busca = campo.value; llenar(); } });
    const buscador = h('div', { class: 'buscador' + (e.busca ? ' abierto' : '') }, h('button', { type: 'button', 'aria-label': 'Buscar', 'aria-expanded': String(!!e.busca), onclick: ev => {
      const abierto = buscador.classList.toggle('abierto');
      ev.currentTarget.setAttribute('aria-expanded', String(abierto));
      if (abierto) campo.focus(); else { campo.value = e.busca = ''; llenar(); }
    } }), campo);
    llenar();
    return [
      cabeza('Clóset'),
      h('div', { class: 'bloque pila' },
        boton('Registrar una prenda', () => nuevaPrenda(), 'fuerte ancho'),
        activas(e.prendas).length > 0 && h('div', { class: 'fila repartida' }, boton('Poner a lavar', lavarRopa), activas(e.prendas).some(fuera) && boton('Ya está disponible', devolverRopa)),
        e.prendas.length > 0 && chips('', F.filter(([v]) => !['favorita', 'pendiente', 'archivada'].includes(v) || v === e.filtro || e.prendas.some(p => p[v])), e.filtro, v => { e.filtro = v; pintar(); }),
        ...(e.prendas.length ? [buscador, nada, rejilla] : [h('p', {}, 'Todavía no hay ropa. Cada vez que te pongas algo nuevo, tómale una foto y queda guardado.')])),
    ];
  },

  refs() {
    return [
      cabeza('Referencias'),
      h('div', { class: 'bloque pila' },
        h('p', {}, 'En Pinterest, toca Compartir y elige Clóset. También puedes elegir una imagen que ya guardaste.'),
        boton('Elegir una imagen', () => elegirArchivo(nuevaRef), 'fuerte ancho'),
        h('div', { class: 'rejilla' }, e.refs.map(r => h('button', { type: 'button', class: 'prenda foto', 'data-ref': r.id, 'aria-label': 'Referencia: ' + r.piezas.map(describir).join(', '), onclick: () => verRef(r) }, h('img', { src: url(r.foto), alt: '', loading: 'lazy' }))))),
    ];
  },

  calendario() {
    e.mes ??= hoy().slice(0, 7);
    const [a, m] = e.mes.split('-').map(Number), n = new Date(a, m, 0).getDate(), hueco = (new Date(a, m - 1, 1).getDay() + 6) % 7;
    const mover = d => { e.mes = fechaLocal(new Date(a, m - 1 + d, 1)).slice(0, 7); pintar(); };
    return [
      cabeza('Calendario'),
      h('div', { class: 'bloque pila' },
        h('div', { class: 'fila', style: 'justify-content:space-between;flex-wrap:nowrap;text-align:center' }, boton('Anterior', () => mover(-1)), h('h3', {}, mayus(new Date(a, m - 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' }))), boton('Siguiente', () => mover(1), '', { disabled: e.mes >= hoy().slice(0, 7) })),
        h('div', { class: 'mes' }, ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map(d => h('b', {}, d)), Array.from({ length: hueco }, () => h('i')),
          Array.from({ length: n }, (_, i) => {
            const f = `${e.mes}-${String(i + 1).padStart(2, '0')}`, ps = usoDe(f);
            const p = ps.find(x => TIPOS[x.tipo]?.lugar === 'arriba') ?? ps[0];
            return h('button', { type: 'button', class: `dia ${ps.length ? 'usado' : ''} ${f === hoy() ? 'hoy' : ''}`, disabled: f > hoy(), 'aria-label': `${fechaBonita(f)}${ps.length ? ': ' + ps.map(x => x.pendiente ? 'prenda pendiente' : describir(x)).join(', ') : ', sin anotar'}`, onclick: () => verDia(f) },
              h('em', {}, String(i + 1)), p && h('img', { src: url(p.foto), alt: '' }));
          })),
        h('p', { class: 'nota' }, 'Toca un día para ver o corregir lo que te pusiste.')),
    ];
  },
};
const cabeza = (t, sub) => h('header', { class: 'cabeza' }, h('div', {}, h('h1', {}, t), sub && h('p', { class: 'nota' }, sub)), h('button', { type: 'button', class: 'enlace', onclick: ajustes }, 'Ajustes'));

const PESTANAS = [['hoy', 'Hoy'], ['closet', 'Clóset'], ['refs', 'Refs'], ['calendario', 'Días']];
// Se crea una sola vez para que la marca amarilla se deslice de una pestaña a otra.
$('#nav').append(h('i', { 'aria-hidden': 'true' }), ...PESTANAS.map(([v, t]) => h('button', { type: 'button', onclick: () => irA(v) }, h('span', {}, t))));
function pintar() {
  $('#vista').replaceChildren(...vistas[e.tab]().filter(Boolean));
  // Con outfits a la vista, manda el que se ve; si no, lo que llevas hoy, en cualquier pestaña.
  const puesto = usoDe(hoy()), idea = e.outfits?.[0];
  if ($('#vista .carril') || !puesto.length) { if (e.outfits) alumbrar(idea ? piezasDe(idea) : []); } else alumbrar(puesto);
  if (e.hayNueva && e.tab === 'hoy') $('.cabeza').after(h('div', { class: 'novedad' }, h('p', {}, 'Hay una versión nueva.'), boton('Actualizar', actualizar)));
  if (e.tab === 'hoy') $('.cabeza').after(...e.refs.filter(refLista).map(r => h('div', { class: 'novedad' }, h('p', {}, 'Ya puedes completar una referencia.'), boton('Verla', () => verRef(r)))));
  const i = PESTANAS.findIndex(([v]) => v === e.tab);
  $('#nav').style.setProperty('--i', i);
  $('#nav').querySelectorAll('button').forEach((b, j) => j === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
const entrar = (el, dx) => !sinMovimiento.matches && el.animate([{ opacity: 0, transform: `translateX(${dx}px)` }, {}], { duration: 200, easing: 'cubic-bezier(.2, .7, .3, 1)' });
function irA(nueva) {
  const lugar = v => PESTANAS.findIndex(p => p[0] === v), lado = Math.sign(lugar(nueva) - lugar(e.tab));
  e.tab = nueva; pintar(); scrollTo(0, 0);
  if (!lado) return;
  sonido('pestana'); entrar($('#vista'), lado * 20);
}

// ---------- Gestos ----------

function menuRapido(desde, titulo, editar, borrar, devolver) {
  const s = hoja(titulo, { corto: true });
  s.poner(h('div', { class: 'pila' }, devolver && boton('Ya está disponible', () => { s.cerrar(); devolver(); }, 'fuerte ancho'), boton('Editar', () => { s.cerrar(); editar(); }, 'ancho'), borrar(s.cerrar)));
  if (sinMovimiento.matches) return;
  // Sale de la prenda que mantuviste presionada.
  const d = s.cuerpo.parentElement, a = desde.getBoundingClientRect(), b = d.getBoundingClientRect();
  d.animate([{ transform: `translate(${a.x + a.width / 2 - b.x - b.width / 2}px, ${a.y + a.height / 2 - b.y - b.height / 2}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2, 1.2, .4, 1)' });
}
let gesto = null;
const soltar = () => { clearTimeout(gesto?.espera); gesto = null; };
$('#vista').addEventListener('pointerdown', ev => {
  soltar();
  if (!ev.isPrimary || ev.button) return;
  gesto = { x: ev.clientX, y: ev.clientY, carril: ev.target.closest('.carril, .minis') };
  const cuadro = ev.target.closest('.prenda'), { prenda, ref } = cuadro?.dataset ?? {};
  const p = prenda && buscar(prenda), r = ref && e.refs.find(x => x.id === ref);
  if (p || r) gesto.espera = setTimeout(() => {
    soltar(); ignorarClic = true; sonido('toque');
    if (p) menuRapido(cuadro, p.pendiente ? 'Prenda pendiente' : mayus(describir(p)), () => formPrenda(p), c => botonBorrar(p, c), !p.pendiente && !p.archivada && fuera(p) && intentar(() => liberar([p])));
    else menuRapido(cuadro, 'Referencia', intentar(() => formRef(r)), c => botonBorrarRef(r, c));
  }, 500);
});
$('#vista').addEventListener('pointermove', ev => gesto && Math.hypot(ev.clientX - gesto.x, ev.clientY - gesto.y) > 10 && clearTimeout(gesto.espera));
$('#vista').addEventListener('pointerup', ev => {
  if (!gesto) return;
  const { x, y, carril } = gesto, dx = ev.clientX - x, dy = ev.clientY - y;
  soltar();
  // Junto a la orilla manda el gesto de regresar de Android, y sobre los outfits el dedo pasa de uno a otro.
  if (ev.pointerType === 'mouse' || carril || x < 24 || x > innerWidth - 24 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  ignorarClic = true;
  const nueva = PESTANAS[PESTANAS.findIndex(q => q[0] === e.tab) - Math.sign(dx)];
  if (nueva) irA(nueva[0]);
});
$('#vista').addEventListener('pointercancel', soltar);
$('#vista').addEventListener('contextmenu', ev => ev.target.closest('.prenda') && ev.preventDefault());

// Los outfits se inclinan según la velocidad con que los arrastras y se enderezan al parar.
let carrilAntes = { x: 0, t: 0 }, enderezar;
document.addEventListener('scroll', ev => {
  const c = ev.target;
  if (sinMovimiento.matches || !c.classList?.contains('carril')) return;
  const { x, t, de } = carrilAntes, ahora = performance.now();
  carrilAntes = { x: c.scrollLeft, t: ahora, de: c };
  if (de === c && ahora - t < 100) c.style.setProperty('--giro', Math.max(-4, Math.min(4, (c.scrollLeft - x) / Math.max(ahora - t, 1) * 2.5)) + 'deg');
  clearTimeout(enderezar); enderezar = setTimeout(() => c.style.setProperty('--giro', '0deg'), 90);
}, true);
document.addEventListener('scrollend', ev => {
  const c = ev.target;
  if (c.matches?.('#vista .carril')) alumbrar(piezasDe(e.outfits[Math.round(c.scrollLeft / c.firstChild.offsetWidth)]));
}, true);

// Jalar hacia abajo desde el tope estira la pantalla. En Hoy, si jalas bastante, salen otros 3 outfits.
let tiron = null;
const vista = $('#vista');
vista.addEventListener('touchstart', ev => { tiron = scrollY <= 0 && ev.touches.length === 1 ? { x: ev.touches[0].clientX, y: ev.touches[0].clientY, d: 0 } : null; }, { passive: true });
vista.addEventListener('touchmove', ev => {
  if (!tiron) return;
  const dx = ev.touches[0].clientX - tiron.x, dy = ev.touches[0].clientY - tiron.y;
  if (!tiron.activo) {
    if (ev.touches.length > 1 || dy < 0 || Math.abs(dx) > dy) { tiron = null; return; }
    if (dy < 5) return;
    tiron.activo = true; soltar();
  }
  ev.preventDefault();
  tiron.d = 110 * (1 - Math.exp(-Math.max(dy, 0) / 160));
  tiron.listo = tiron.d > 65 && e.tab === 'hoy' && !!$('#vista .carril');
  vista.dataset.tiron = tiron.listo ? 'Suelta para ver otros 3' : '';
  vista.style.transform = `translateY(${tiron.d}px)`;
}, { passive: false });
const soltarTiron = ev => {
  const t = tiron; tiron = null;
  if (!t?.activo) return;
  vista.style.transform = ''; vista.dataset.tiron = '';
  if (!sinMovimiento.matches) vista.animate([{ transform: `translateY(${t.d}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3, 1.5, .5, 1)' });
  if (t.listo && ev.type === 'touchend') { sonido('toque'); verOtros(); }
};
vista.addEventListener('touchend', soltarTiron);
vista.addEventListener('touchcancel', soltarTiron);

// ---------- Prendas ----------

function elegirArchivo(listo, camara = false) {
  const i = h('input', { type: 'file', accept: 'image/*', capture: camara && 'environment' });
  i.addEventListener('change', () => i.files[0] && listo(i.files[0]));
  i.click();
}

// Con una prenda ya guardada, solo le cambia la foto y conserva sus datos e historial.
function nuevaPrenda(prenda = null) {
  const s = hoja(prenda ? 'Cambiar la foto' : 'Registrar una prenda', { corto: true });
  const ir = f => { s.cerrar(); sonido('foto'); formPrenda(prenda, f); };
  calentar().catch(console.error);
  s.poner(h('p', {}, 'Extiéndela sola, con buena luz, sin taparla con tu sombra. Deja espacio por los cuatro lados: si toca la orilla de la foto, el recorte la muerde.'),
    h('div', { class: 'pila' }, boton('Tomar foto', () => elegirArchivo(ir, true), 'fuerte ancho'), boton('Elegir de la galería', () => elegirArchivo(ir), 'ancho')));
}

let obrero, turno = 0;
function abrirObrero() {
  if (obrero) return obrero;
  obrero = new Worker('recorte.worker.js', { type: 'module' });
  obrero.addEventListener('error', () => obrero = null); // si falla al calentar, la foto abre otro
  return obrero;
}
// Carga el modelo mientras tomas la foto. Si aún no está en el celular no lo baja: eso espera a que haya una foto.
async function calentar() {
  if (NATIVO || await self.caches?.match(new URL('modelos/silueta.onnx', location.href))) abrirObrero().postMessage({ calentar: true });
}
function recortar(foto, alAvanzar) {
  abrirObrero();
  const w = obrero, id = ++turno;
  return new Promise(si => {
    const r = {};
    const fin = error => { w.removeEventListener('message', oir); w.removeEventListener('error', mal); si({ ...r, error }); };
    const mal = () => { obrero = null; fin('El recorte no pudo arrancar'); };
    const oir = ({ data }) => {
      if (data.progreso !== undefined) return alAvanzar(data.progreso);
      if (data.id !== id) return;
      if (data.entera) r.entera = data.entera;
      else if (data.recortando) alAvanzar(null);
      else if (data.error) fin(data.error);
      else { Object.assign(r, data); fin(); }
    };
    w.addEventListener('message', oir); w.addEventListener('error', mal);
    w.postMessage({ id, foto });
  });
}

// prenda existente para editar, o archivo para registrar una nueva.
async function formPrenda(prenda, archivo) {
  const nueva = !prenda, s = hoja(nueva ? 'Prenda nueva' : prenda.pendiente ? 'Completar prenda' : 'Editar prenda');
  const p = nueva ? { id: crypto.randomUUID(), creada: Date.now(), colores: [], estampado: false, corte: 'normal', ocasion: 'casual', clima: 'cualquiera', archivada: false } : structuredClone(prenda);
  let sugeridos = p.sugeridos ?? p.colores, corte = {}, automatico = nueva || !!prenda.pendiente; // automatico: el color lo puso la app, no tú
  if (archivo) {
    const barra = h('progress', { max: '1' }), texto = h('p', {}, 'Preparando la foto…');
    s.poner(h('div', { class: 'previa esqueleto' }, h('img', { src: url(archivo), alt: 'Tu foto' })), dice('Dame un momento. La perfección toma su tiempo.', 'piensa'), texto, barra);
    corte = await recortar(archivo, v => {
      if (v === null) { texto.textContent = 'Recortando…'; barra.removeAttribute('value'); }
      else { texto.textContent = 'Preparando el recorte. La primera vez descarga 59 MB; después queda guardado.'; barra.value = v; }
    });
    if (!s.cuerpo.isConnected) return;
    if (!corte.entera) { s.poner(h('p', {}, 'No se pudo abrir esa foto. Prueba con otra en JPG o PNG.'), boton('Elegir otra foto', () => { s.cerrar(); nuevaPrenda(prenda); }, 'fuerte ancho')); return; }
    p.foto = corte.recorte ?? corte.entera;
    sugeridos = [...new Set([...p.colores, ...(corte.colores ?? []).map(c => c.hex)])]; // los ya elegidos siguen a la vista para poder quitarlos
    if (sugeridos.length && !p.colores.length) p.colores = [sugeridos[0]];
    p.sugeridos = sugeridos;
    sonido(corte.recorte ? 'listo' : 'error');
  }

  const img = h('img', { src: url(p.foto), alt: 'Prenda' }), form = h('div', { class: 'pila', style: 'gap:24px' });
  const casilla = h('input', { type: 'checkbox', checked: nueva });
  const guardar = pendiente => intentar(async () => {
    p.pendiente = pendiente;
    if (p.tipo && TIPOS[p.tipo].lugar === 'pies') delete p.corte;
    if (!pendiente) delete p.sugeridos;
    await db.poner('prendas', p);
    if (nueva && casilla.checked) { const ya = outfitsDia(hoy()), ultimo = ya.at(-1) ?? { ocasion: e.ocasion, prendas: [] }; await guardarDia(hoy(), [...ya.slice(0, -1), { ...ultimo, prendas: [...new Set([...ultimo.prendas, p.id])] }]); }
    s.cerrar(); await cambio(); avisar(pendiente ? 'Guardada como pendiente. Complétala en Clóset.' : 'Prenda guardada.');
  });
  const listo = boton('Guardar prenda', guardar(false), 'fuerte ancho');
  const muestras = h('div', { class: 'pila' });

  const pintarColores = () => {
    const tocar = hex => { if (automatico && !p.colores.includes(hex)) p.colores = []; automatico = false; p.colores = p.colores.includes(hex) ? p.colores.filter(c => c !== hex) : [...p.colores, hex].slice(-3); pintarColores(); };
    const cuadro = (hex, nombre) => { const i = p.colores.indexOf(hex); return h('button', { type: 'button', class: 'color', color: hex, 'aria-label': nombre, title: nombre, 'aria-pressed': String(i >= 0), 'data-n': String(i + 1), onclick: () => tocar(hex) }); };
    muestras.replaceChildren(h('h3', {}, 'Color'), h('p', { class: 'nota' }, 'El 1 es el principal y el 2 el secundario, por ejemplo en unas rayas. ' + (automatico ? 'Si la foto salió oscura, toca el color real y reemplaza al sugerido.' : 'Toca un color elegido para quitarlo.')),
      ...(sugeridos.length ? [h('p', { class: 'nota' }, 'De la foto'), h('div', { class: 'fila' }, sugeridos.map(x => cuadro(x, 'Sugerido: ' + nombreColor(x))))] : []),
      boton('Tomar el color de la foto', intentar(async () => {
        const hex = await gotero(p.foto);
        if (!hex) return;
        p.colores = [hex, ...(automatico ? [] : p.colores.filter(c => c !== hex))].slice(0, 3); automatico = false;
        if (!sugeridos.includes(hex)) sugeridos = [...sugeridos, hex];
        pintarColores();
      })),
      h('p', { class: 'nota' }, 'Lista'), h('div', { class: 'fila' }, COLORES.map(c => cuadro(c.hex, mayus(c.nombre)))),
      h('p', {}, p.colores.length ? 'Elegido: ' + lista(p.colores.map(nombreColor)) + '.' : 'Elige al menos un color.'));
    listo.disabled = !p.tipo || !p.colores.length;
  };
  const pintarForm = () => {
    form.replaceChildren(
      chips('Qué es', Object.entries(TIPOS).map(([v, t]) => [v, t.nombre]), p.tipo, v => {
        p.tipo = v; p.clima = TIPOS[v].clima; p.ocasion = TIPOS[v].ocasion ?? 'casual'; delete p.usosMax; pintarForm();
      }),
      muestras,
      ...(p.tipo && TIPOS[p.tipo].lugar !== 'pies' ? [chips('Corte', CORTES, p.corte, v => p.corte = v)] : []),
      chips('Tela', Object.entries(PATRONES), p.patron ?? (p.estampado ? null : 'liso'), v => { p.patron = v; p.estampado = v !== 'liso'; }),
      chips('Para', [...OCASIONES, ['ambas', 'Casual y formal']], p.ocasion, v => p.ocasion = v),
      chips('Clima', [['calor', 'Calor'], ['frio', 'Frío'], ['cualquiera', 'Cualquiera']], p.clima, v => p.clima = v),
      ...(p.tipo ? [h('div', { class: 'pila', style: 'gap:8px' }, chips('Después de usarla un día', REPETIR, usosMax(p) === Infinity ? 0 : usosMax(p), v => p.usosMax = v), h('p', { class: 'nota' }, 'Al llegar a ese límite entra en lavado 7 días. Si pasa 7 días sin usarse, la cuenta empieza de nuevo.'))] : []));
    pintarColores();
  };
  pintarForm();
  const opciones = h('div'), antes = {};
  const mostrar = f => { p.foto = f; img.src = url(f); Object.assign(antes, corte); };
  const pintarOpciones = () => opciones.replaceChildren(...(corte.recorte ? [chips('', [[true, 'Usar el recorte'], [false, 'Usar la foto entera']], p.foto === corte.recorte, v => mostrar(v ? corte.recorte : corte.entera))] : []));
  mostrar(p.foto); pintarOpciones();
  // La foto original se desvanece sobre el recorte ya listo.
  const relevo = archivo && !sinMovimiento.matches && h('img', { src: url(archivo), alt: '' });
  if (relevo) relevo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' }).onfinish = () => relevo.remove();
  s.poner(
    h('div', { class: 'previa' }, img, relevo),
    opciones,
    corte.error && h('p', { class: 'alerta' }, `${corte.error}. Puedes guardar la foto entera, marcar la prenda con Retocar o tomar otra.`),
    h('div', { class: 'fila' },
      archivo && boton('Retocar', async () => { const n = await retocar(corte); if (n) { Object.assign(corte, n); mostrar(corte.recorte); pintarOpciones(); } }),
      boton('Girar', intentar(async () => { const f = p.foto; if (corte.entera) await girarCorte(corte); mostrar(f === antes.recorte ? corte.recorte : f === antes.entera ? corte.entera : await girarFoto(f)); pintarOpciones(); })),
      boton(archivo ? 'Repetir la foto' : 'Cambiar la foto', () => { s.cerrar(); nuevaPrenda(prenda); })),
    form,
    nueva && h('label', { class: 'casilla' }, casilla, 'La llevo puesta hoy'),
    h('div', { class: 'pila' }, listo, (nueva || prenda.pendiente) && boton('Completar después', guardar(true), 'ancho'), prenda?.pendiente && botonBorrar(prenda, s.cerrar)));
}

// Color de un punto: promedio contra el ruido de la cámara, solo con lo parecido al centro, para no mezclar dos rayas.
function colorEn(datos, w, a, px, py) {
  const t = [0, 0, 0], m = (py * w + px) * 4; let n = 0;
  for (let j = Math.max(0, py - 2); j <= Math.min(a - 1, py + 2); j++) for (let i = Math.max(0, px - 2); i <= Math.min(w - 1, px + 2); i++) {
    const k = (j * w + i) * 4;
    if (datos[m + 3] > 200 && datos[k + 3] > 200 && Math.hypot(datos[k] - datos[m], datos[k + 1] - datos[m + 1], datos[k + 2] - datos[m + 2]) < 45) { n++; for (let q = 0; q < 3; q++) t[q] += datos[k + q]; }
  }
  return n ? '#' + t.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('') : null;
}

// Gotero: devuelve el color del punto que elijas en la foto, o null si cierras.
const gotero = async (foto, desde = [.5, .5]) => {
  const b = await createImageBitmap(foto), w = b.width, a = b.height, c = h('canvas', { width: w, height: a, class: 'gotero', tabindex: '0', role: 'img', 'aria-label': 'Foto. Toca o arrastra para elegir un color; con teclado, usa las flechas.' });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0);
  const datos = x.getImageData(0, 0, w, a).data;
  const LUPA = 15, lupa = h('canvas', { width: LUPA, height: LUPA, class: 'lupa', 'aria-hidden': 'true' }), xl = lupa.getContext('2d');
  const muestra = h('span', { class: 'color' }), nombre = h('p', { role: 'status' });
  const mira = h('span', { class: 'mira' });
  return new Promise(si => {
    let r = null, elegido = null, px = 0, py = 0;
    const s = hoja('Tomar el color', { alCerrar: () => si(r) });
    const usar = boton('Usar este color', () => { r = elegido; s.cerrar(); }, 'fuerte ancho');
    const leer = (nx, ny) => {
      px = Math.min(w - 1, Math.max(0, Math.round(nx))); py = Math.min(a - 1, Math.max(0, Math.round(ny)));
      elegido = colorEn(datos, w, a, px, py);
      xl.clearRect(0, 0, LUPA, LUPA); xl.drawImage(b, px - (LUPA >> 1), py - (LUPA >> 1), LUPA, LUPA, 0, 0, LUPA, LUPA);
      mira.style.left = (px + .5) / w * 100 + '%'; mira.style.top = (py + .5) / a * 100 + '%';
      muestra.style.background = elegido ?? 'transparent';
      nombre.textContent = elegido ? mayus(nombreColor(elegido)) : 'Ahí no hay prenda. Toca sobre la tela.';
      usar.disabled = !elegido;
    };
    const punto = ev => { const m = c.getBoundingClientRect(); leer((ev.clientX - m.left) / m.width * w, (ev.clientY - m.top) / m.height * a); };
    let baja = false;
    c.addEventListener('pointerdown', ev => { baja = true; c.setPointerCapture(ev.pointerId); punto(ev); });
    c.addEventListener('pointermove', ev => baja && punto(ev));
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => baja = false);
    c.addEventListener('keydown', ev => { const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[ev.key]; if (d) { ev.preventDefault(); leer(px + d[0], py + d[1]); } });
    s.poner(h('p', {}, 'Toca la prenda o arrastra el dedo. La lupa muestra el punto exacto.'),
      h('div', { class: 'lectura' }, lupa, muestra, nombre), h('div', { class: 'lienzo-gotero' }, c, mira), usar);
    leer(desde[0] * w, desde[1] * a);
  });
};

const aBlob = c => new Promise(si => c.toBlob(si, 'image/webp', .85));
async function girarFoto(foto) {
  const b = await createImageBitmap(foto), c = h('canvas', { width: b.height, height: b.width }), x = c.getContext('2d');
  x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(b, 0, 0);
  return aBlob(c);
}
async function girarCorte(corte) {
  if (corte.recorte) {
    const [e, r] = await Promise.all([corte.entera, corte.recorte].map(f => createImageBitmap(f)));
    corte.lugar = [e.height - corte.lugar[1] - r.height, corte.lugar[0]];
    corte.recorte = await girarFoto(corte.recorte);
  }
  corte.entera = await girarFoto(corte.entera);
}

// Pincel para devolver lo que el recorte se comió o borrar lo que sobró. Devuelve { recorte, lugar } o null.
const retocar = ({ entera, recorte, lugar }) => new Promise(async si => {
  let r = null, modo = 'destination-out', previo = null;
  const s = hoja('Retocar el recorte', { alCerrar: () => si(r) });
  const foto = await createImageBitmap(entera), w = foto.width, a = foto.height;
  const nuevo = () => { const c = h('canvas', { width: w, height: a }); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [vista, xv] = nuevo(), [mascara, xm] = nuevo(), [capa, xc] = nuevo(), pasos = [];
  if (recorte) xm.drawImage(await createImageBitmap(recorte), ...lugar);
  const pintar = () => {
    xc.globalCompositeOperation = 'copy'; xc.drawImage(mascara, 0, 0);
    xc.globalCompositeOperation = 'source-in'; xc.drawImage(foto, 0, 0);
    xv.clearRect(0, 0, w, a); xv.globalAlpha = .28; xv.drawImage(foto, 0, 0); xv.globalAlpha = 1; xv.drawImage(capa, 0, 0);
  };
  const grosor = h('input', { type: 'range', min: '8', max: '120', value: '36', 'aria-label': 'Tamaño del pincel' });
  const punto = ev => { const b = vista.getBoundingClientRect(); return [(ev.clientX - b.left) / b.width * w, (ev.clientY - b.top) / b.height * a]; };
  const trazo = ev => {
    const p = punto(ev);
    xm.globalCompositeOperation = modo; xm.lineCap = 'round'; xm.lineWidth = +grosor.value;
    xm.beginPath(); xm.moveTo(...previo); xm.lineTo(p[0] + .01, p[1]); xm.stroke(); previo = p; pintar();
  };
  vista.className = 'retoque'; vista.setAttribute('aria-label', 'Prenda. Pinta con el dedo.');
  vista.addEventListener('pointerdown', ev => { vista.setPointerCapture(ev.pointerId); if (pasos.push(xm.getImageData(0, 0, w, a)) > 8) pasos.shift(); previo = punto(ev); trazo(ev); });
  vista.addEventListener('pointermove', ev => previo && trazo(ev));
  for (const t of ['pointerup', 'pointercancel']) vista.addEventListener(t, () => previo = null);
  if (!recorte) modo = 'source-over';
  pintar();
  s.poner(h('p', {}, 'Lo pálido queda fuera del recorte. Pinta con el dedo.'),
    chips('', [['source-over', 'Devolver'], ['destination-out', 'Borrar']], modo, v => modo = v),
    h('label', { class: 'pila' }, 'Tamaño del pincel', grosor), vista,
    h('div', { class: 'pila' }, boton('Usar este recorte', async () => {
      const d = xm.getImageData(0, 0, w, a).data; let x0 = w, y0 = a, x1 = -1, y1 = -1;
      for (let i = 0; i < w * a; i++) if (d[i * 4 + 3] > 127) { const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < 0) return avisar('No queda nada de la prenda. Devuelve alguna parte.', 'error');
      const c = h('canvas', { width: x1 - x0 + 1, height: y1 - y0 + 1 }); c.getContext('2d').drawImage(capa, -x0, -y0);
      r = { recorte: await aBlob(c), lugar: [x0, y0] }; s.cerrar();
    }, 'fuerte ancho'), boton('Deshacer', () => { const p = pasos.pop(); if (p) { xm.putImageData(p, 0, 0); pintar(); } }, 'ancho')));
});

const botonBorrar = (p, cerrar) => boton('Borrar prenda', intentar(async () => {
  const n = fechasDe(p.id, e.usos, hoy()).length;
  const texto = `Se borra la foto${n ? ` y se quita de ${n === 1 ? 'un día' : n + ' días'} del calendario` : ''}. No se puede deshacer.${p.pendiente || p.archivada ? '' : ' Si solo ya no la tienes, mejor archívala: así conservas su historial.'}`;
  if (!await preguntar(`¿Borrar ${p.pendiente ? 'esta prenda pendiente' : describir(p)}?`, texto, [['Mantén presionado para borrar', true, 'mantener']])) return;
  await db.borrarPrenda(p.id, e.usos);
  cerrar(); await cambio(); avisar('Prenda borrada.');
}), 'ancho peligro');

function verPrenda(p) {
  if (p.pendiente) return formPrenda(p);
  const s = hoja(mayus(describir(p)));
  const fechas = fechasDe(p.id, e.usos, hoy()), hasta = descansaHasta(p, e.usos, hoy()), quedan = usosMax(p) - puestas(p, e.usos, hoy());
  const r = h('div', { class: 'pila' });
  const corazon = h('button', { type: 'button', class: 'corazon', 'aria-pressed': String(!!p.favorita), onclick: intentar(async () => {
    p = { ...buscar(p.id), favorita: !p.favorita };
    await db.poner('prendas', p); await cargar(); pintar();
    corazon.setAttribute('aria-pressed', String(p.favorita));
    if (p.favorita && !sinMovimiento.matches) corazon.firstChild.animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], { delay: 750, duration: 320, easing: 'ease-out' });
  }) }, h('i', {}, h('b')), 'Favorita');
  s.poner(h('div', { class: 'previa' }, h('img', { src: url(p.foto), alt: describir(p) })),
    h('p', {}, fechas.length ? `Te la pusiste ${fechas.length} ${fechas.length === 1 ? 'vez' : 'veces'}. La última, el ${corta(fechas.at(-1))}.` : 'Todavía no te la has puesto.', hasta ? ` En lavado hasta el ${corta(hasta)}.` : quedan > 0 && quedan < Infinity && fechas.length ? ` Puedes ponértela ${quedan === 1 ? 'una vez' : quedan + ' veces'} antes de lavarla.` : ''),
    corazon, r,
    h('div', { class: 'pila' },
      !p.archivada && boton('Combinar con esta', function combinar() {
        const x = armar({ ...ctx(), fija: p, ...(p.ocasion === 'deporte' && { ocasion: 'deporte' }) });
        r.replaceChildren(h('div', { class: 'carril', style: 'padding-inline:0' }, x.outfits.map(o => tarjeta(o, { alUsar: s.cerrar, alApartar: q => q.id === p.id ? s.cerrar() : combinar() }))), ...(x.falta.length ? [h('p', { class: 'alerta' }, textoFalta(x.falta))] : []));
        r.scrollIntoView({ behavior: 'smooth' });
      }, 'fuerte ancho'),
      !p.archivada && (fuera(p) ? boton('Ya está disponible', intentar(async () => { await liberar([p]); s.cerrar(); }), 'ancho') : [
        boton('Poner a lavar', intentar(async () => { await lavar([p]); s.cerrar(); avisar(`En lavado. Vuelve el ${corta(descansaHasta(buscar(p.id), e.usos, hoy()))}.`); }), 'ancho'),
        boton('Hoy no está disponible', intentar(async () => { await apartarHoy(p); s.cerrar(); avisar('Hoy no la sugiero. Mañana vuelve sola.'); }), 'ancho')]),
      h('a', { class: 'boton ancho', href: busquedaPinterest(p, e.prendas), target: '_blank', rel: 'noopener noreferrer' }, 'Buscar ideas en Pinterest'),
      boton('Editar', () => { s.cerrar(); formPrenda(p); }, 'ancho'),
      boton(p.archivada ? 'Devolver al clóset' : 'Archivar: ya no la tengo', intentar(async () => { await db.poner('prendas', { ...p, archivada: !p.archivada }); s.cerrar(); await cambio(); avisar(p.archivada ? 'De vuelta en el clóset.' : 'Archivada. Su historial se conserva.'); }), 'ancho'),
      botonBorrar(p, s.cerrar)));
}

function verDia(f) {
  const n = outfitsDia(f).length;
  if (!n) return editarOutfit(f, 0);
  const s = hoja(mayus(fechaBonita(f))), editar = i => { s.cerrar(); editarOutfit(f, i); };
  s.poner(verOutfits(f, 'rejilla', editar), boton('Agregar otro outfit', () => editar(n), 'ancho'));
}

function editarOutfit(f, i) {
  const todos = outfitsDia(f), o = { ocasion: f === hoy() ? e.ocasion : undefined, prendas: [], ...todos[i] };
  const s = hoja(todos.length > 1 || i ? `Outfit ${i + 1}` : mayus(fechaBonita(f)));
  const ids = new Set(o.prendas.filter(buscar));
  const ps = e.prendas.filter(p => !p.archivada || ids.has(p.id)).sort((a, b) => ids.has(b.id) - ids.has(a.id));
  s.poner(h('p', {}, ps.length ? (todos[i] ? 'Marca lo que te pusiste. Si lo dejas vacío, se borra.' : 'Marca lo que te pusiste.') : 'Primero registra alguna prenda.'),
    ps.length && chips('Ocasión', OCASIONES, o.ocasion, v => o.ocasion = v),
    ps.length && boton('Guardar', intentar(async () => { await guardarDia(f, Object.assign([...todos], { [i]: { ...o, prendas: [...ids] } })); s.cerrar(); await cambio(); avisar('Día guardado.'); }), 'fuerte ancho'),
    h('div', { class: 'rejilla' }, ps.map(p => mini(p, ev => { const b = ev.currentTarget; ids.has(p.id) ? ids.delete(p.id) : ids.add(p.id); b.setAttribute('aria-pressed', String(ids.has(p.id))); }, { 'aria-pressed': String(ids.has(p.id)) }))));
}

// ---------- Referencias ----------

const ACCESORIOS = ['Reloj', 'Cadena', 'Anillo', 'Gorra', 'Gafas', 'Bolso cruzado', 'Cinturón', 'Bufanda'];

const nuevaRef = intentar(async archivo => {
  let bmp;
  try { bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { return avisar('No se pudo abrir esa imagen. Prueba con una captura de pantalla.', 'error'); }
  const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  await formRef({ id: crypto.randomUUID(), creada: Date.now(), foto: await aBlob(c), piezas: [], accesorios: [] });
});

async function formRef(ref) {
  const bmp = await createImageBitmap(ref.foto), w = bmp.width, a = bmp.height, x = h('canvas', { width: w, height: a }).getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  const datos = x.getImageData(0, 0, w, a).data;
  const s = hoja('Leer la referencia'), acc = new Set(ref.accesorios);
  // Las referencias guardadas antes no traen patrón: "estampada" pasa a "dibujo" y se puede precisar.
  const piezas = ref.piezas.map(p => ({ ...structuredClone(p), corte: p.corte ?? 'normal', patron: p.patron ?? (p.estampado ? 'dibujo' : 'liso') }));
  const pin = h('button', { type: 'button', class: 'pin', 'aria-label': 'Imagen de referencia. Toca cada prenda.' }, h('img', { src: url(ref.foto), alt: '' }));
  const filas = h('div', { class: 'pila' });
  const guardar = boton('Guardar y replicar con mi ropa', intentar(async () => {
    const nueva = { ...ref, accesorios: [...acc], piezas: piezas.map(({ colores, ...p }) => ({ ...p, estampado: p.patron !== 'liso', colores: p.patron === 'liso' ? colores.slice(0, 1) : colores, corte: TIPOS[p.tipo].lugar === 'pies' ? undefined : p.corte })) };
    await db.poner('refs', nueva); s.cerrar(); e.tab = 'refs'; await cambio(); verRef(nueva);
  }), 'fuerte ancho', { disabled: true });
  const listo = () => guardar.disabled = !piezas.length || piezas.some(p => !p.tipo);

  const fila = (p, i) => {
    const t = TIPOS[p.tipo], color = (n, nombre) => h('button', { type: 'button', class: 'elegir-color', onclick: intentar(async () => {
      const hex = await gotero(ref.foto, [p.x ?? .5, p.y ?? .5]);
      if (hex) { p.colores[n] = hex; pintarF(); }
    }) }, h('i', { class: 'color', color: p.colores[n] }), h('span', {}, nombre, h('small', {}, p.colores[n] ? mayus(nombreColor(p.colores[n])) : 'Toca para elegir')));
    return h('fieldset', { class: 'pieza-ref' }, h('legend', {}, `Prenda ${i + 1}`),
      sel(`Qué es la prenda ${i + 1}`, [['', '¿Qué es?'], ...Object.entries(TIPOS).map(([v, q]) => [v, q.nombre])], p.tipo, v => {
        p.tipo = v; p.capa = TIPOS[v]?.lugar === 'capa';
        const arriba = piezas.filter(q => TIPOS[q.tipo]?.nivel >= 0);
        if (arriba.length > 1 && !arriba.some(q => q.capa)) { const m = arriba.reduce((x, q) => TIPOS[q.tipo].nivel > TIPOS[x.tipo].nivel ? q : x); m.capa = TIPOS[m.tipo].nivel > 0; }
        pintarF();
      }),
      t?.lugar !== 'pies' && sel(`Corte de la prenda ${i + 1}`, CORTES.map(([v, q]) => [v, 'Corte ' + q.toLowerCase()]), p.corte, v => p.corte = v),
      sel(`Patrón de la prenda ${i + 1}`, Object.entries(PATRONES), p.patron, v => { p.patron = v; pintarF(); }),
      h('div', { class: 'colores-ref' }, color(0, p.patron === 'liso' ? 'Color' : 'Principal'), p.patron !== 'liso' && color(1, 'Secundario')),
      t?.nivel > 0 && h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: !!p.capa, onchange: ev => { piezas.forEach(q => q.capa = false); p.capa = ev.target.checked; pintarF(); } }), 'Va encima de otra, abierta o como abrigo'),
      h('button', { type: 'button', class: 'enlace', onclick: () => { piezas.splice(i, 1); pintarF(); } }, 'Quitar esta prenda'));
  };
  const pintarF = () => {
    pin.querySelectorAll('.punto').forEach(n => n.remove());
    piezas.forEach((p, i) => { if (p.x === undefined) return; const n = h('span', { class: 'punto', color: p.colores[0] }, h('b', { style: 'color:#fff;text-shadow:0 0 3px #000,0 0 3px #000' }, String(i + 1))); n.style.left = p.x * 100 + '%'; n.style.top = p.y * 100 + '%'; pin.append(n); });
    filas.replaceChildren(...piezas.map(fila));
    listo();
  };
  pin.addEventListener('click', ev => {
    if (!ev.detail && !ev.clientX) return avisar('Toca la imagen sobre una prenda.', 'error');
    if (piezas.length >= 5) return avisar('Máximo 5 prendas. Quita una para marcar otra.', 'error');
    const b = pin.getBoundingClientRect(), px = (ev.clientX - b.left) / b.width, py = (ev.clientY - b.top) / b.height;
    piezas.push({ x: px, y: py, tipo: '', corte: 'normal', patron: 'liso', colores: [colorEn(datos, w, a, Math.min(w - 1, px * w | 0), Math.min(a - 1, py * a | 0))] });
    pintarF();
  });
  pintarF();
  s.poner(h('p', {}, 'Toca cada prenda en la imagen. Si hay una camisa abierta sobre una camiseta, marca las dos.'), pin, filas,
    h('fieldset', { class: 'chips' }, h('legend', {}, 'Accesorios'), ACCESORIOS.map(q => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(acc.has(q)), onclick: ev => { acc.has(q) ? acc.delete(q) : acc.add(q); ev.currentTarget.setAttribute('aria-pressed', String(acc.has(q))); } }, q))),
    guardar);
}
const sel = (nombre, ops, valor, alCambiar) => h('select', { 'aria-label': nombre, onchange: ev => alCambiar(ev.target.value) }, ops.map(([v, t]) => h('option', { value: v, selected: v === valor }, t)));

const botonBorrarRef = (ref, cerrar) => boton('Borrar la referencia', intentar(async () => {
  if (!await preguntar('Borrar la referencia', 'Se quita de la app y deja de influir en las sugerencias. No se puede deshacer.', [['Mantén presionado para borrar', true, 'mantener']])) return;
  await db.borrar('refs', ref.id); cerrar(); await cambio();
}), 'ancho peligro');

// La referencia espera aviso y todas sus prendas ya están disponibles.
const refLista = r => r.avisar && r.lista <= hoy();
async function esperarRef(ref, avisar) {
  await db.poner('refs', { ...e.refs.find(r => r.id === ref.id), avisar, lista: undefined, notificada: false });
  await cargar(); pintar();
}
function verRef(ref) {
  const s = hoja('Replicar'), o = replicar(ref, ctx()), cuando = completaEl(o);
  if (refLista(ref)) esperarRef(ref, false).catch(console.error); // ya la vio: el aviso cumplió
  s.poner(h('div', { class: 'previa' }, h('img', { src: url(ref.foto), alt: 'Referencia' })),
    h('h2', {}, 'Con tu ropa'),
    piezasDe(o).length ? tarjeta(o, { alUsar: s.cerrar, alApartar: () => { s.cerrar(); verRef(ref); } }) : h('p', {}, 'Todavía no tienes prendas para replicarla. La referencia queda guardada.'),
    cuando && h('p', {}, `La puedes completar desde el ${corta(cuando)}.`),
    cuando && boton(ref.avisar ? 'Ya no me avises' : 'Avisarme cuando se pueda', intentar(async () => {
      const cerrada = !ref.avisar && await activarAviso();
      await esperarRef(ref, !ref.avisar); s.cerrar();
      avisar(ref.avisar ? 'Listo, no te aviso.' : cerrada ? `Te aviso cuando se pueda, desde el ${corta(cuando)}.` : `Lo verás en Hoy al abrir la app, desde el ${corta(cuando)}. Para avisarte con la app cerrada, instálala y acepta las notificaciones.`);
    }), 'ancho'),
    boton('Corregir la referencia', intentar(async () => { s.cerrar(); await formRef(ref); }), 'ancho'),
    botonBorrarRef(ref, s.cerrar));
}

async function recibirCompartido() {
  if (NATIVO) return escuchar('Closet', 'compartido', intentar(async ({ imagen }) => {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    e.tab = 'refs'; pintar();
    imagen ? nuevaRef(await (await fetch(imagen)).blob()) : faltaImagen();
  }));
  const q = new URLSearchParams(location.search).get('compartido');
  if (!q) return;
  history.replaceState(null, '', location.pathname);
  e.tab = 'refs'; pintar();
  if (q === 'imagen') {
    const c = await caches.open('closet-compartido'), clave = new URL('compartido', location.href).href, r = await c.match(clave);
    if (r) { await c.delete(clave); return nuevaRef(await r.blob()); }
  }
  faltaImagen();
}
function faltaImagen() {
  const s = hoja('Falta la imagen', { corto: true });
  s.poner(h('p', {}, 'Pinterest mandó solo el enlace, sin la foto. En el pin, descarga la imagen o toma una captura, y elígela aquí.'), boton('Elegir la imagen', () => elegirArchivo(f => { s.cerrar(); nuevaRef(f); }), 'fuerte ancho'));
}

// ---------- Clima ----------

async function pedirUbicacion() {
  const pos = await new Promise((si, no) => navigator.geolocation.getCurrentPosition(si, () => no(new Error('no hay permiso de ubicación. Elige el clima a mano.')), { timeout: 15000, maximumAge: 36e5 }));
  // Redondeado a unos 11 km: alcanza para el clima y no dice dónde vives.
  await db.poner('ajustes', { id: 'lugar', lat: +pos.coords.latitude.toFixed(1), lon: +pos.coords.longitude.toFixed(1) });
  await verTiempo();
}
async function verTiempo() {
  const l = await db.leer('ajustes', 'lugar');
  if (!l) return;
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}&daily=apparent_temperature_max,apparent_temperature_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
  if (!r.ok) throw new Error('el servicio del clima no respondió. Elige el clima a mano.');
  const d = (await r.json()).daily, max = Math.round(d.apparent_temperature_max[0]), min = Math.round(d.apparent_temperature_min[0]);
  e.tiempo = { max, min, lluvia: d.precipitation_probability_max[0] ?? 0, clase: max >= 27 ? 'calor' : max < 19 ? 'frio' : 'templado' };
  e.clima = null; e.outfits = null; e.vistos.clear(); if (e.tab === 'hoy') pintar();
}

// ---------- Actualizaciones ----------

// Devuelve el número de la versión publicada si es más nueva que la abierta, o null.
async function versionNueva() {
  if (NATIVO) { const n = await publicada(); return n > VERSION ? n : null; }
  const r = await fetch('version.js', { cache: 'no-store', signal: AbortSignal.timeout(10000) }).catch(() => { throw new Error('revisa tu conexión e intenta de nuevo.'); });
  if (!r.ok) throw new Error('la página no respondió. Intenta más tarde.');
  const n = +(await r.text()).match(/VERSION = (\d+)/)[1];
  return n > VERSION ? n : null;
}
const actualizar = intentar(async () => {
  if (NATIVO) return descargarVersion();
  avisar('Actualizando…', null);
  const r = await (await navigator.serviceWorker?.getRegistration())?.update(), sw = r?.installing ?? r?.waiting;
  // Recargar antes de que la copia nueva esté lista volvería a abrir la anterior.
  if (sw) await new Promise((si, no) => {
    const ver = () => sw.state === 'activated' ? si() : sw.state === 'redundant' && no(new Error('la descarga se cortó. Revisa tu conexión e intenta de nuevo.'));
    sw.addEventListener('statechange', ver); ver();
  });
  location.reload();
});
// En la app: descarga el APK con su avance y abre el instalador de Android.
async function descargarVersion() {
  const n = await versionNueva();
  if (!n) return avisar(`Ya tienes la última versión (${VERSION}).`);
  const version = `1.0.${n}`, s = hoja('Actualizar Clóset', { corto: true });
  const texto = h('p', { role: 'status' }, 'Se descarga aquí mismo y Android te pide confirmar. Tu ropa y tu calendario se conservan.'), barra = h('progress', { max: '100', value: '0', 'aria-label': 'Descarga' });
  const instalar = async () => {
    const { estado } = await llamar('Actualizar', 'instalar', { version });
    texto.textContent = estado === 'permiso' ? 'Activa «Permitir de esta fuente» para Clóset y vuelve a tocar Instalar.' : 'Si Play Protect avisa, elige Más detalles y luego Instalar de todas formas. No desinstales Clóset: se borraría tu ropa.';
  };
  const bInstalar = boton('Instalar', intentar(instalar), 'fuerte ancho');
  const bBajar = boton('Descargar e instalar', async () => {
    s.poner(texto, barra); texto.textContent = 'Descargando…'; alBajar = p => { barra.value = p; texto.textContent = `Descargando ${p} %`; };
    try { await llamar('Actualizar', 'descargar', { version }); } catch { texto.textContent = 'La descarga se cortó. Revisa tu conexión e intenta de nuevo.'; return s.poner(texto, bBajar); }
    s.poner(texto, bInstalar);
    intentar(instalar)();
  }, 'fuerte ancho');
  s.poner(texto, (await llamar('Actualizar', 'instalador')).version === version ? bInstalar : bBajar);
}
let alBajar = () => {};
let revisada = 0;
async function revisarVersion() {
  if (NATIVO && Date.now() - revisada < 36e5) return; // GitHub limita las consultas por hora
  revisada = Date.now();
  if (await versionNueva().catch(() => null) && !e.hayNueva) { e.hayNueva = true; if (e.tab === 'hoy') pintar(); }
}
// Pide permiso para avisar con la app cerrada. Solo funciona con la app instalada y Chrome decide la hora.
async function activarAviso() {
  if (NATIVO) return (await llamar('Closet', 'permitirAvisos')).ok;
  if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') return false;
  try { await (await navigator.serviceWorker.ready).periodicSync.register('version', { minInterval: 864e5 }); return true; } catch { return false; }
}
const buscarVersion = intentar(async () => {
  avisar('Buscando…', null);
  const aviso = await activarAviso();
  if (await versionNueva()) return await preguntar('Hay una versión nueva', 'Se actualiza en un momento. Tu ropa y tu calendario se conservan.', [['Actualizar ahora', true, 'fuerte']]) && actualizar();
  avisar(`Ya tienes la última versión (${VERSION}).${aviso ? ' Te avisaré cuando salga otra.' : ''}`);
});

// ---------- Ajustes y respaldo ----------

const aTexto = b => new Promise((si, no) => { const f = new FileReader(); f.onload = () => si(f.result); f.onerror = () => no(f.error); f.readAsDataURL(b); });

const exportar = intentar(async ev => {
  const b = ev.currentTarget, pie = b.nextElementSibling, total = e.prendas.length + e.refs.length;
  let van = 0;
  const avance = () => { const v = total ? van / total : 1; b.style.setProperty('--p', v); pie.textContent = Math.round(v * 100) + ' %'; };
  b.classList.add('progreso'); b.disabled = true; avance();
  try { await crearCopia(() => { van++; avance(); }); b.textContent = 'Copia guardada'; }
  finally { b.classList.remove('progreso'); b.disabled = false; pie.textContent = ''; }
});
async function crearCopia(alAvanzar) {
  const conFoto = xs => Promise.all(xs.map(async x => { const foto = await aTexto(x.foto); alAvanzar(); return { ...x, foto }; }));
  const datos = { app: 'closet', version: 1, prendas: await conFoto(e.prendas), usos: e.usos, refs: await conFoto(e.refs) };
  if (NATIVO) { await guardarCopia(`closet-${hoy()}.json`, JSON.stringify(datos)); return avisar('Copia creada en Descargas.'); }
  const u = URL.createObjectURL(new Blob([JSON.stringify(datos)], { type: 'application/json' }));
  h('a', { href: u, download: `closet-${hoy()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  avisar('Copia creada en Descargas.');
}

const importar = intentar(async archivo => {
  let d;
  try { d = JSON.parse(await archivo.text()); } catch { throw new Error('ese archivo no es una copia de Clóset.'); }
  const hex = c => Array.isArray(c) && c.every(x => /^#[0-9a-f]{6}$/i.test(x)), fotoOk = f => typeof f === 'string' && /^data:image\/(webp|png|jpeg);base64,/.test(f);
  const prendaOk = p => typeof p.id === 'string' && fotoOk(p.foto) && hex(p.colores) && [p.lavando, p.lavada].every(f => !f || /^\d{4}-\d\d-\d\d$/.test(f)) && (p.pendiente || (Object.hasOwn(TIPOS, p.tipo) && p.colores.length));
  const refOk = r => typeof r.id === 'string' && fotoOk(r.foto) && Array.isArray(r.piezas) && r.piezas.every(p => Object.hasOwn(TIPOS, p.tipo) && hex(p.colores) && p.colores.length);
  const usoOk = u => /^\d{4}-\d\d-\d\d$/.test(u.fecha) && Array.isArray(u.prendas) && (u.outfits === undefined || (Array.isArray(u.outfits) && u.outfits.every(o => Array.isArray(o?.prendas))));
  if (d?.app !== 'closet' || !d.prendas?.every?.(prendaOk) || !d.refs?.every?.(refOk) || !d.usos?.every?.(usoOk)) throw new Error('ese archivo no es una copia válida de Clóset. No se cambió nada.');
  if (e.prendas.length && !await preguntar('Recuperar la copia', `Trae ${d.prendas.length} prendas y ${d.usos.length} días. Lo que coincida con lo que ya tienes se reemplaza; lo demás se conserva.`, [['Recuperar', true, 'fuerte']])) return;
  const conBlob = xs => Promise.all(xs.map(async x => ({ ...x, foto: await (await fetch(x.foto)).blob() })));
  const [prendas, refs] = await Promise.all([conBlob(d.prendas), conBlob(d.refs)]);
  await db.ponerVarios({ prendas, refs, usos: d.usos });
  await cambio(); avisar(`Recuperadas ${prendas.length} prendas.`);
});

function ajustes() {
  const s = hoja('Ajustes');
  s.poner(
    chips('Apariencia', [['auto', 'Como el celular'], ['claro', 'Clara'], ['oscuro', 'Oscura']], localStorage.tema ?? 'auto', v => { localStorage.tema = v; aplicarTema(); }),
    chips('Sonidos', [['si', 'Con sonido'], ['no', 'En silencio']], localStorage.sonido ?? 'si', v => { localStorage.sonido = v; sonido('listo'); }),
    h('section', { class: 'pila' }, h('h3', {}, 'Copia de seguridad'), h('p', {}, `Tu clóset vive solo en este celular. ${NATIVO ? 'Si desinstalas la app' : 'Si borras los datos de Chrome'}, se pierde. Guarda una copia de vez en cuando.`), boton('Guardar una copia', exportar, 'fuerte ancho copia'), h('p', { class: 'nota', role: 'status' }), boton('Recuperar una copia', () => elegirCopia(), 'ancho')),
    h('section', { class: 'pila' }, h('h3', {}, 'Clima'), h('p', {}, 'Se consulta en Open-Meteo con tu ubicación redondeada a unos 11 km. Es lo único que sale del celular. Tus fotos no se envían a nadie.'), boton('Actualizar mi ubicación', intentar(async () => { await pedirUbicacion(); avisar('Ubicación actualizada.'); }), 'ancho')),
    h('section', { class: 'pila' }, h('h3', {}, 'Actualizaciones'), h('p', {}, `Tienes la versión ${VERSION}. Si aceptas las notificaciones, te aviso cuando salga otra.`), boton('Buscar actualización', buscarVersion, 'ancho')));
}
function elegirCopia() {
  const i = h('input', { type: 'file', accept: '.json,application/json' });
  i.addEventListener('change', () => i.files[0] && importar(i.files[0]));
  i.click();
}

// ---------- Arranque ----------

if (!NATIVO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(console.error);
navigator.storage?.persist?.();
aplicarTema();
await cargar();
pintar();
recibirCompartido().catch(console.error);
if (NATIVO) {
  escuchar('Actualizar', 'progreso', ({ p }) => alBajar(p));
  escuchar('Actualizar', 'abrir', () => actualizar());
  // El botón Atrás de Android (MainActivity.java): true si aquí había algo que cerrar.
  window.atras = () => {
    const d = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (d) d.close(); else if (e.tab !== 'hoy') { e.tab = 'hoy'; pintar(); } else return false;
    return true;
  };
}
verTiempo().catch(console.error);
revisarVersion();
let dia = hoy();
document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarVersion(); if (!document.hidden && dia !== hoy()) { dia = hoy(); cambio(); verTiempo().catch(console.error); } });
