import * as db from './db.js';
import {
  COLORES, LUGARES, NOMBRE_LUGAR, TIPOS, activas, alternativas, armar, busquedaPinterest, cambiar, claveDe, descansaHasta,
  describir, fechaLocal, fechasDe, nombreColor, piezasDe, replicar,
} from './reglas.js';

const $ = s => document.querySelector(s);
const e = { tab: 'hoy', ocasion: 'casual', clima: null, tiempo: null, prendas: [], usos: [], refs: [], vistos: new Set(), outfits: null, falta: [], filtro: 'todo', mes: null };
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

let reloj;
function avisar(texto) {
  // Un <dialog> abierto tapa lo de afuera: el aviso se muda adentro.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append($('#aviso'));
  $('#aviso').textContent = texto; $('#aviso').classList.add('ver');
  clearTimeout(reloj); reloj = setTimeout(() => $('#aviso').classList.remove('ver'), 3500);
}
const intentar = fn => async (...a) => { try { return await fn(...a); } catch (err) { console.error(err); avisar(err.name === 'QuotaExceededError' ? 'No hay espacio en el celular para guardar. Libera espacio e intenta otra vez.' : 'No se pudo completar: ' + err.message); } };

function hoja(titulo, { corto = false, alCerrar } = {}) {
  const cuerpo = h('div');
  const d = h('dialog', { class: corto ? 'corto' : '', 'aria-label': titulo },
    h('header', {}, h('h2', {}, titulo), h('button', { type: 'button', class: 'enlace', onclick: () => d.close() }, 'Cerrar')), cuerpo);
  d.addEventListener('close', () => { if (d.contains($('#aviso'))) document.body.append($('#aviso')); d.remove(); alCerrar?.(); });
  document.body.append(d); d.showModal();
  return { cuerpo, cerrar: () => d.close(), poner: (...x) => cuerpo.replaceChildren(...x.flat(3).filter(Boolean)) };
}
// Devuelve el valor elegido, o null si cierra sin elegir.
const preguntar = (titulo, texto, opciones) => new Promise(si => {
  let r = null;
  const s = hoja(titulo, { corto: true, alCerrar: () => si(r) });
  s.poner(h('p', {}, texto), h('div', { class: 'pila' }, opciones.map(([t, v, c]) => boton(t, () => { r = v; s.cerrar(); }, 'ancho ' + (c ?? '')))));
});

function chips(titulo, opciones, valor, alElegir) {
  const f = h('fieldset', { class: 'chips' }, titulo && h('legend', {}, titulo));
  for (const [v, t] of opciones) f.append(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === valor), onclick: ev => {
    f.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === ev.currentTarget)));
    alElegir(v);
  } }, t));
  return f;
}
const OCASIONES = [['casual', 'Casual'], ['formal', 'Formal']];
const CLIMAS = [['calor', 'Calor'], ['templado', 'Templado'], ['frio', 'Frío']];
const CORTES = [['ajustado', 'Ajustado'], ['normal', 'Normal'], ['ancho', 'Ancho']];

async function cargar() {
  [e.prendas, e.usos, e.refs] = await Promise.all(['prendas', 'usos', 'refs'].map(db.todo));
  e.prendas.sort((a, b) => b.creada - a.creada); e.refs.sort((a, b) => b.creada - a.creada);
}
async function cambio() { await cargar(); e.outfits = null; e.vistos.clear(); pintar(); }
const buscar = id => e.prendas.find(p => p.id === id);
const usoDe = f => e.usos.find(u => u.fecha === f)?.prendas.map(buscar).filter(Boolean) ?? [];
const clima = () => e.clima ?? e.tiempo?.clase ?? 'templado';
const ctx = () => ({ closet: e.prendas, usos: e.usos, hoy: hoy(), ocasion: e.ocasion, clima: clima(), refs: e.refs });
const guardarDia = (fecha, ids) => ids.length ? db.poner('usos', { fecha, prendas: [...new Set(ids)] }) : db.borrar('usos', fecha);

function mini(p, onclick, mas = {}) {
  const hasta = descansaHasta(p, e.usos, hoy());
  const estado = p.pendiente ? 'Pendiente' : hasta ? 'Hasta ' + fechaBonita(hasta, { day: 'numeric', month: 'short' }) : '';
  const nombre = p.pendiente ? 'Prenda pendiente' : mayus(describir(p));
  return h(onclick ? 'button' : 'div', { type: onclick && 'button', class: 'prenda', onclick, 'aria-label': nombre + (hasta ? ', descansa hasta ' + corta(hasta) : ''), ...mas },
    h('img', { src: url(p.foto), alt: '', loading: 'lazy' }), estado && h('span', {}, estado));
}

// ---------- Outfit ----------

function tarjeta(o, { alCambiar, alUsar }) {
  const t = h('article', { class: 'outfit' });
  const pintarT = () => {
    const mesa = h('div', { class: 'mesa' + (o.piezas.capa ? ' con-capa' : '') });
    for (const l of LUGARES) {
      const p = o.piezas[l];
      if (p) mesa.append(h('button', { type: 'button', class: 'pieza ' + l, 'aria-label': `Cambiar ${describir(p)}`, onclick: () => elegirPieza(o, l, n => { o = n; alCambiar?.(n); pintarT(); }) }, h('img', { src: url(p.foto), alt: describir(p) })));
      else if (l !== 'capa') mesa.append(h('div', { class: 'pieza vacia ' + l }, 'Falta: ' + NOMBRE_LUGAR[l]));
    }
    const piezas = piezasDe(o);
    t.replaceChildren(mesa,
      h('div', { class: 'muestras' }, piezas.map(p => h('div', { class: 'muestra' }, h('i', { color: p.colores[0] }), mayus(describir(p))))),
      ...o.avisos.map(a => h('p', { class: 'alerta' }, `${mayus(describir(buscar(a.id)))} descansa hasta el ${corta(a.hasta)}.`)),
      ...(o.notas ?? []).map(notaRef),
      h('p', { class: 'nota' }, 'Accesorio: ' + o.accesorio + '.'),
      boton('Me lo pongo', intentar(async () => { if (await ponerse(piezas)) alUsar?.(); }), 'fuerte ancho'),
      o.piezas.arriba && !o.piezas.capa && h('button', { type: 'button', class: 'enlace', onclick: () => elegirPieza(o, 'capa', n => { o = n; alCambiar?.(n); pintarT(); }) }, 'Agregar una capa encima') || '');
  };
  pintarT();
  return t;
}

function notaRef(n) {
  const quiere = n.pieza && describir(n.pieza);
  const texto = n.clase === 'falta' ? (quiere ? `La referencia lleva ${quiere} y no tienes nada parecido.` : `Te falta registrar: ${NOMBRE_LUGAR[n.lugar]}.`)
    : n.clase === 'reemplazo' ? `La referencia lleva ${quiere}. Lo más parecido que tienes libre: ${describir(n.prenda)}.`
      : `Tu ${describir(n.prenda)} se parece más, pero descansa hasta el ${corta(n.hasta)}.`;
  return h('p', {}, texto);
}

function elegirPieza(o, lugar, listo) {
  const s = hoja(lugar === 'capa' ? 'Capa encima' : 'Cambiar ' + NOMBRE_LUGAR[lugar]);
  const alt = alternativas(o, lugar, o.notas ? { ...ctx(), ocasion: null, clima: null } : ctx());
  const poner = p => { listo({ ...cambiar(o, lugar, p, ctx()), notas: o.notas?.filter(n => n.lugar !== lugar) }); s.cerrar(); };
  s.poner(
    alt.length ? h('p', { class: 'nota' }, 'Primero las que mejor combinan. Las que tienen fecha están en descanso.') : h('p', {}, lugar === 'capa' ? 'No tienes otra prenda que vaya encima de esta.' : 'No tienes otra que sirva para este clima y ocasión.'),
    h('div', { class: 'rejilla' }, alt.map(a => mini(a.prenda, () => poner(a.prenda)))),
    lugar === 'capa' && o.piezas.capa && boton('Quitar la capa', () => poner(undefined), 'ancho'));
}

async function ponerse(piezas) {
  const f = hoy(), ya = usoDe(f), nuevas = piezas.map(p => p.id);
  const otras = ya.filter(p => !nuevas.includes(p.id));
  let ids = nuevas;
  if (otras.length) {
    const r = await preguntar('Hoy ya tienes algo marcado', `Marcaste ${lista(otras.map(p => p.pendiente ? 'una prenda pendiente' : describir(p)))}. ¿Qué hacemos?`, [['Cambiarlo por este outfit', 'cambiar', 'fuerte'], ['Sumar este outfit', 'sumar']]);
    if (!r) return false;
    if (r === 'sumar') ids = [...ya.map(p => p.id), ...nuevas];
  }
  await guardarDia(f, ids);
  e.masIdeas = false;
  await cambio(); scrollTo(0, 0); avisar('Anotado en el calendario de hoy.');
  return true;
}

function generar() {
  const r = armar({ ...ctx(), vistos: e.vistos });
  if (!r.outfits.length && e.vistos.size) { e.vistos.clear(); Object.assign(r, armar(ctx())); avisar('Ya viste todas las combinaciones. Empezamos otra vez.'); }
  r.outfits.forEach(o => e.vistos.add(claveDe(o)));
  e.outfits = r.outfits; e.falta = r.falta;
}

const vistas = {
  hoy() {
    if (!e.outfits) generar();
    const usado = usoDe(hoy()), t = e.tiempo;
    const vestido = !e.masIdeas && ['arriba', 'abajo', 'pies'].every(l => usado.some(p => TIPOS[p.tipo]?.lugar === l));
    if (vestido) return [cabeza(mayus(fechaBonita(hoy()))), h('div', { class: 'bloque pila' }, h('h2', {}, 'Hoy llevas'), h('div', { class: 'rejilla' }, usado.map(p => mini(p, () => verPrenda(p)))), boton('Corregir', () => editarDia(hoy()), 'ancho'), boton('Ver otras ideas para hoy', () => { e.masIdeas = true; pintar(); }, 'ancho'))];
    const otra = fn => v => { fn(v); e.outfits = null; e.vistos.clear(); pintar(); };
    const hay = activas(e.prendas).length;
    return [
      cabeza(mayus(fechaBonita(hoy()))),
      h('div', { class: 'bloque pila' },
        usado.length > 0 && h('div', { class: 'pila' }, h('h3', {}, 'Hoy llevas'), h('div', { class: 'minis' }, usado.map(p => mini(p, () => verPrenda(p)))), h('button', { type: 'button', class: 'enlace', onclick: () => editarDia(hoy()) }, 'Corregir')),
        chips('', OCASIONES, e.ocasion, otra(v => e.ocasion = v)),
        chips('', CLIMAS, clima(), otra(v => e.clima = v)),
        t ? h('p', { class: 'nota' }, `Sensación de ${t.min}° a ${t.max}° hoy${t.lluvia >= 50 ? `, con ${t.lluvia} % de probabilidad de lluvia` : ''}.`)
          : h('button', { type: 'button', class: 'enlace', onclick: intentar(pedirUbicacion) }, 'Usar el clima de donde estoy'),
        hay > 0 && e.falta.length > 0 && h('p', { class: 'alerta' }, `Para ${e.ocasion} con este clima te falta: ${lista(e.falta.map(l => NOMBRE_LUGAR[l]))}.`),
        !hay && h('div', { class: 'pila' }, h('h2', {}, 'Empieza con lo que llevas puesto hoy'), h('p', {}, 'Registra una prenda de arriba, un pantalón y unos zapatos, y aquí te saldrán outfits.'), boton('Registrar una prenda', nuevaPrenda, 'fuerte ancho')),
        clima() === 'frio' && e.outfits.some(o => o.piezas.arriba && TIPOS[o.piezas.arriba.tipo].nivel < 2 && !o.piezas.capa) && h('p', { class: 'alerta' }, 'Hace frío y no tienes nada abrigado para ponerte encima.')),
      e.outfits.length > 0 && h('div', { class: 'pila', style: 'margin-top:14px' },
        h('div', { class: 'carril', tabindex: '0', role: 'region', 'aria-label': 'Outfits sugeridos' }, e.outfits.map((o, i) => tarjeta(o, { alCambiar: n => e.outfits[i] = n }))),
        h('div', { class: 'bloque' }, boton('Ver otros 3', () => { generar(); pintar(); document.querySelector('.carril')?.scrollTo(0, 0); }, 'ancho'))),
    ];
  },

  closet() {
    const F = [['todo', 'Todo'], ['arriba', 'Arriba'], ['abajo', 'Abajo'], ['pies', 'Zapatos'], ['pendiente', 'Pendientes'], ['archivada', 'Archivadas']];
    const ve = p => e.filtro === 'archivada' ? p.archivada : !p.archivada && (e.filtro === 'todo' || (e.filtro === 'pendiente' ? p.pendiente : !p.pendiente && (TIPOS[p.tipo].lugar === e.filtro || (e.filtro === 'arriba' && TIPOS[p.tipo].lugar === 'capa'))));
    const ps = e.prendas.filter(ve);
    return [
      cabeza('Clóset'),
      h('div', { class: 'bloque pila' },
        boton('Registrar una prenda', nuevaPrenda, 'fuerte ancho'),
        e.prendas.length > 0 && chips('', F.filter(([v]) => !['pendiente', 'archivada'].includes(v) || v === e.filtro || e.prendas.some(p => p[v])), e.filtro, v => { e.filtro = v; pintar(); }),
        ps.length ? h('div', { class: 'rejilla' }, ps.map(p => mini(p, () => p.pendiente ? formPrenda(p) : verPrenda(p))))
          : h('p', {}, e.prendas.length ? 'No hay prendas aquí.' : 'Todavía no hay ropa. Cada vez que te pongas algo nuevo, tómale una foto y queda guardado.')),
    ];
  },

  refs() {
    return [
      cabeza('Referencias'),
      h('div', { class: 'bloque pila' },
        h('p', {}, 'En Pinterest, toca Compartir y elige Clóset. También puedes elegir una imagen que ya guardaste.'),
        boton('Elegir una imagen', () => elegirArchivo(nuevaRef), 'fuerte ancho'),
        h('div', { class: 'rejilla' }, e.refs.map(r => h('button', { type: 'button', class: 'prenda foto', 'aria-label': 'Referencia: ' + r.piezas.map(describir).join(', '), onclick: () => verRef(r) }, h('img', { src: url(r.foto), alt: '', loading: 'lazy' }))))),
    ];
  },

  calendario() {
    e.mes ??= hoy().slice(0, 7);
    const [a, m] = e.mes.split('-').map(Number), n = new Date(a, m, 0).getDate(), hueco = (new Date(a, m - 1, 1).getDay() + 6) % 7;
    const mover = d => { e.mes = fechaLocal(new Date(a, m - 1 + d, 1)).slice(0, 7); pintar(); };
    return [
      cabeza('Calendario'),
      h('div', { class: 'bloque pila' },
        h('div', { class: 'fila', style: 'justify-content:space-between' }, boton('Anterior', () => mover(-1)), h('h3', {}, mayus(new Date(a, m - 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' }))), boton('Siguiente', () => mover(1), '', { disabled: e.mes >= hoy().slice(0, 7) })),
        h('div', { class: 'mes' }, ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'].map(d => h('b', {}, d)), Array.from({ length: hueco }, () => h('i')),
          Array.from({ length: n }, (_, i) => {
            const f = `${e.mes}-${String(i + 1).padStart(2, '0')}`, ps = usoDe(f);
            const p = ps.find(x => TIPOS[x.tipo]?.lugar === 'arriba') ?? ps[0];
            return h('button', { type: 'button', class: `dia ${ps.length ? 'usado' : ''} ${f === hoy() ? 'hoy' : ''}`, disabled: f > hoy(), 'aria-label': `${fechaBonita(f)}${ps.length ? ': ' + ps.map(x => x.pendiente ? 'prenda pendiente' : describir(x)).join(', ') : ', sin anotar'}`, onclick: () => editarDia(f) },
              h('em', {}, String(i + 1)), p && h('img', { src: url(p.foto), alt: '' }));
          })),
        h('p', { class: 'nota' }, 'Toca un día para ver o corregir lo que te pusiste.')),
    ];
  },
};
const cabeza = t => h('header', { class: 'cabeza' }, h('h1', {}, t), h('button', { type: 'button', class: 'enlace', onclick: ajustes }, 'Ajustes'));

function pintar() {
  $('#vista').replaceChildren(...vistas[e.tab]().filter(Boolean));
  $('#nav').replaceChildren(...[['hoy', 'Hoy'], ['closet', 'Clóset'], ['refs', 'Refs'], ['calendario', 'Días']].map(([v, t]) =>
    h('button', { type: 'button', 'aria-current': v === e.tab && 'page', onclick: () => { e.tab = v; pintar(); scrollTo(0, 0); } }, h('span', {}, t))));
}

// ---------- Prendas ----------

function elegirArchivo(listo, camara = false) {
  const i = h('input', { type: 'file', accept: 'image/*', capture: camara && 'environment' });
  i.addEventListener('change', () => i.files[0] && listo(i.files[0]));
  i.click();
}

function nuevaPrenda() {
  const s = hoja('Registrar una prenda', { corto: true });
  const ir = f => { s.cerrar(); formPrenda(null, f); };
  s.poner(h('p', {}, 'Extiéndela sola, con buena luz, sin taparla con tu sombra y dejando un poco de espacio alrededor.'),
    h('div', { class: 'pila' }, boton('Tomar foto', () => elegirArchivo(ir, true), 'fuerte ancho'), boton('Elegir de la galería', () => elegirArchivo(ir), 'ancho')));
}

let obrero, turno = 0;
function recortar(foto, alAvanzar) {
  obrero ??= new Worker('recorte.worker.js', { type: 'module' });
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
  let sugeridos = p.sugeridos ?? p.colores, corte = {};
  if (nueva) {
    const barra = h('progress', { max: '1' }), texto = h('p', {}, 'Preparando la foto…');
    s.poner(h('div', { class: 'previa' }, h('img', { src: URL.createObjectURL(archivo), alt: 'Tu foto' })), texto, barra);
    corte = await recortar(archivo, v => {
      if (v === null) { texto.textContent = 'Recortando…'; barra.removeAttribute('value'); }
      else { texto.textContent = 'Preparando el recorte. La primera vez descarga 59 MB; después queda guardado.'; barra.value = v; }
    });
    if (!s.cuerpo.isConnected) return;
    if (!corte.entera) { s.poner(h('p', {}, 'No se pudo abrir esa foto. Prueba con otra en JPG o PNG.'), boton('Elegir otra foto', () => { s.cerrar(); nuevaPrenda(); }, 'fuerte ancho')); return; }
    p.foto = corte.recorte ?? corte.entera;
    sugeridos = (corte.colores ?? []).map(c => c.hex);
    if (sugeridos.length) p.colores = [sugeridos[0]];
    p.sugeridos = sugeridos;
  }

  const img = h('img', { src: url(p.foto), alt: 'Prenda' }), form = h('div', { class: 'pila', style: 'gap:22px' });
  const casilla = h('input', { type: 'checkbox', checked: nueva });
  const guardar = pendiente => intentar(async () => {
    p.pendiente = pendiente;
    if (p.tipo && TIPOS[p.tipo].lugar === 'pies') delete p.corte;
    if (!pendiente) delete p.sugeridos;
    await db.poner('prendas', p);
    if (nueva && casilla.checked) await guardarDia(hoy(), [...usoDe(hoy()).map(x => x.id), p.id]);
    s.cerrar(); await cambio(); avisar(pendiente ? 'Guardada como pendiente. Complétala en Clóset.' : 'Prenda guardada.');
  });
  const listo = boton('Guardar prenda', guardar(false), 'fuerte ancho');
  const muestras = h('div', { class: 'pila' });

  const pintarColores = () => {
    const tocar = hex => { p.colores = p.colores.includes(hex) ? p.colores.filter(c => c !== hex) : [...p.colores, hex].slice(-3); pintarColores(); };
    const cuadro = (hex, nombre) => { const i = p.colores.indexOf(hex); return h('button', { type: 'button', class: 'color', color: hex, 'aria-label': nombre, title: nombre, 'aria-pressed': String(i >= 0), 'data-n': String(i + 1), onclick: () => tocar(hex) }); };
    muestras.replaceChildren(h('h3', {}, 'Color'), h('p', { class: 'nota' }, 'El 1 es el principal. Si la foto salió oscura, quita el sugerido y elige el color real.'),
      ...(sugeridos.length ? [h('p', { class: 'nota' }, 'De la foto'), h('div', { class: 'fila' }, sugeridos.map(x => cuadro(x, 'Sugerido: ' + nombreColor(x))))] : []),
      h('p', { class: 'nota' }, 'Lista'), h('div', { class: 'fila' }, COLORES.map(c => cuadro(c.hex, mayus(c.nombre)))),
      h('p', {}, p.colores.length ? 'Elegido: ' + lista(p.colores.map(nombreColor)) + '.' : 'Elige al menos un color.'));
    listo.disabled = !p.tipo || !p.colores.length;
  };
  const pintarForm = () => {
    form.replaceChildren(
      chips('Qué es', Object.entries(TIPOS).map(([v, t]) => [v, t.nombre]), p.tipo, v => {
        p.tipo = v; p.clima = TIPOS[v].clima; p.ocasion = v === 'formales' ? 'formal' : 'casual'; pintarForm();
      }),
      muestras,
      ...(p.tipo && TIPOS[p.tipo].lugar !== 'pies' ? [chips('Corte', CORTES, p.corte, v => p.corte = v)] : []),
      chips('Tela', [[false, 'Lisa'], [true, 'Estampada o con rayas']], p.estampado, v => p.estampado = v),
      chips('Para', [...OCASIONES, ['ambas', 'Las dos']], p.ocasion, v => p.ocasion = v),
      chips('Clima', [['calor', 'Calor'], ['frio', 'Frío'], ['cualquiera', 'Cualquiera']], p.clima, v => p.clima = v));
    pintarColores();
  };
  pintarForm();
  s.poner(
    h('div', { class: 'previa' }, img),
    nueva && corte.recorte && chips('', [[true, 'Usar el recorte'], [false, 'Usar la foto entera']], true, v => { p.foto = v ? corte.recorte : corte.entera; img.src = url(p.foto); }),
    nueva && corte.error && h('p', { class: 'alerta' }, `${corte.error}. Puedes guardar la foto entera o tomar otra.`),
    nueva && h('button', { type: 'button', class: 'enlace', onclick: () => { s.cerrar(); nuevaPrenda(); } }, 'Repetir la foto'),
    form,
    nueva && h('label', { class: 'casilla' }, casilla, 'La llevo puesta hoy'),
    h('div', { class: 'pila' }, listo, (nueva || prenda.pendiente) && boton('Completar después', guardar(true), 'ancho')));
}

function verPrenda(p) {
  if (p.pendiente) return formPrenda(p);
  const s = hoja(mayus(describir(p)));
  const fechas = fechasDe(p.id, e.usos, hoy()), hasta = descansaHasta(p, e.usos, hoy());
  const r = h('div', { class: 'pila' });
  s.poner(h('div', { class: 'previa' }, h('img', { src: url(p.foto), alt: describir(p) })),
    h('p', {}, fechas.length ? `Te la pusiste ${fechas.length} ${fechas.length === 1 ? 'vez' : 'veces'}. La última, el ${corta(fechas.at(-1))}.` : 'Todavía no te la has puesto.', hasta ? ` Descansa hasta el ${corta(hasta)}.` : ''),
    r,
    h('div', { class: 'pila' },
      !p.archivada && boton('Combinar con esta', () => {
        const x = armar({ ...ctx(), fija: p });
        r.replaceChildren(h('div', { class: 'carril', style: 'padding:0' }, x.outfits.map(o => tarjeta(o, { alUsar: s.cerrar }))), ...(x.falta.length ? [h('p', { class: 'alerta' }, `Para ${e.ocasion} con este clima te falta: ${lista(x.falta.map(l => NOMBRE_LUGAR[l]))}.`)] : []));
        r.scrollIntoView({ behavior: 'smooth' });
      }, 'fuerte ancho'),
      h('a', { class: 'boton ancho', href: busquedaPinterest(p, e.prendas), target: '_blank', rel: 'noopener noreferrer' }, 'Buscar ideas en Pinterest'),
      boton('Editar', () => { s.cerrar(); formPrenda(p); }, 'ancho'),
      boton(p.archivada ? 'Devolver al clóset' : 'Archivar: ya no la tengo', intentar(async () => { await db.poner('prendas', { ...p, archivada: !p.archivada }); s.cerrar(); await cambio(); avisar(p.archivada ? 'De vuelta en el clóset.' : 'Archivada. Su historial se conserva.'); }), 'ancho')));
}

function editarDia(f) {
  const s = hoja(mayus(fechaBonita(f)));
  const ids = new Set(usoDe(f).map(p => p.id));
  const ps = e.prendas.filter(p => !p.archivada || ids.has(p.id)).sort((a, b) => ids.has(b.id) - ids.has(a.id));
  s.poner(h('p', {}, ps.length ? 'Marca lo que te pusiste.' : 'Primero registra alguna prenda.'),
    ps.length && boton('Guardar el día', intentar(async () => { await guardarDia(f, [...ids]); s.cerrar(); await cambio(); avisar('Día guardado.'); }), 'fuerte ancho'),
    h('div', { class: 'rejilla' }, ps.map(p => mini(p, ev => { const b = ev.currentTarget; ids.has(p.id) ? ids.delete(p.id) : ids.add(p.id); b.setAttribute('aria-pressed', String(ids.has(p.id))); }, { 'aria-pressed': String(ids.has(p.id)) }))));
}

// ---------- Referencias ----------

const ACCESORIOS = ['Reloj', 'Cadena', 'Anillo', 'Gorra', 'Gafas', 'Bolso cruzado', 'Cinturón', 'Bufanda'];

const nuevaRef = intentar(async archivo => {
  let bmp;
  try { bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); } catch { return avisar('No se pudo abrir esa imagen. Prueba con una captura de pantalla.'); }
  const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0, c.width, c.height);
  const foto = await new Promise(si => c.toBlob(si, 'image/webp', .85));
  const s = hoja('Leer la referencia'), piezas = [], acc = new Set();
  const pin = h('button', { type: 'button', class: 'pin', 'aria-label': 'Imagen de referencia. Toca el color de cada prenda.' }, h('img', { src: url(foto), alt: '' }));
  const filas = h('div', { class: 'pila' });
  const guardar = boton('Guardar y replicar con mi ropa', intentar(async () => {
    const ref = { id: crypto.randomUUID(), creada: Date.now(), foto, piezas: piezas.map(({ tipo, corte, estampado, colores }) => ({ tipo, corte: TIPOS[tipo].lugar === 'pies' ? undefined : corte, estampado, colores })), accesorios: [...acc] };
    await db.poner('refs', ref); s.cerrar(); e.tab = 'refs'; await cambio(); verRef(ref);
  }), 'fuerte ancho', { disabled: true });
  const pintarF = () => {
    pin.querySelectorAll('.punto').forEach(n => n.remove());
    piezas.forEach((p, i) => { const n = h('span', { class: 'punto', color: p.colores[0] }, h('b', { style: 'color:#fff;text-shadow:0 0 3px #000,0 0 3px #000' }, String(i + 1))); n.style.left = p.x * 100 + '%'; n.style.top = p.y * 100 + '%'; pin.append(n); });
    // El corte no aplica a los zapatos.
    filas.replaceChildren(...piezas.map((p, i) => h('div', { class: 'renglon' },
      h('span', { class: 'color', color: p.colores[0], title: nombreColor(p.colores[0]) }),
      sel(`Tipo de la prenda ${i + 1}`, [['', `${i + 1}. ¿Qué es?`], ...Object.entries(TIPOS).map(([v, t]) => [v, t.nombre])], p.tipo, (v, n) => { p.tipo = v; n.nextElementSibling.style.visibility = TIPOS[v]?.lugar === 'pies' ? 'hidden' : ''; listo(); }),
      sel(`Corte de la prenda ${i + 1}`, CORTES, p.corte, v => p.corte = v, TIPOS[p.tipo]?.lugar === 'pies' && 'visibility:hidden'),
      h('label', {}, h('input', { type: 'checkbox', checked: p.estampado, onchange: ev => p.estampado = ev.target.checked }), 'Estampada'),
      h('button', { type: 'button', class: 'enlace', onclick: () => { piezas.splice(i, 1); pintarF(); } }, 'Quitar'))));
    listo();
  };
  const listo = () => guardar.disabled = !piezas.length || piezas.some(p => !p.tipo);
  pin.addEventListener('click', ev => {
    if (!ev.detail && !ev.clientX) return avisar('Toca la imagen sobre una prenda.');
    const b = pin.getBoundingClientRect(), px = (ev.clientX - b.left) / b.width, py = (ev.clientY - b.top) / b.height;
    if (piezas.length >= 5) return avisar('Máximo 5 prendas. Quita una para marcar otra.');
    const lado = 9, d = x.getImageData(Math.max(0, Math.min(c.width - lado, px * c.width - 4)), Math.max(0, Math.min(c.height - lado, py * c.height - 4)), lado, lado).data, t = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) t[j] += d[i + j];
    piezas.push({ x: px, y: py, tipo: '', corte: 'normal', estampado: false, colores: ['#' + t.map(v => Math.round(v / lado / lado).toString(16).padStart(2, '0')).join('')] });
    pintarF();
  });
  s.poner(h('p', {}, 'Toca el color de cada prenda en la imagen y di qué es.'), pin, filas,
    h('fieldset', { class: 'chips' }, h('legend', {}, 'Accesorios'), ACCESORIOS.map(a => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: ev => { acc.has(a) ? acc.delete(a) : acc.add(a); ev.currentTarget.setAttribute('aria-pressed', String(acc.has(a))); } }, a))),
    guardar);
});
const sel = (nombre, ops, valor, alCambiar, style) => h('select', { 'aria-label': nombre, style, onchange: ev => alCambiar(ev.target.value, ev.target) }, ops.map(([v, t]) => h('option', { value: v, selected: v === valor }, t)));

function verRef(ref) {
  const s = hoja('Replicar'), o = replicar(ref, ctx());
  s.poner(h('div', { class: 'previa' }, h('img', { src: url(ref.foto), alt: 'Referencia' })),
    h('h2', {}, 'Con tu ropa'),
    piezasDe(o).length ? tarjeta(o, { alUsar: s.cerrar }) : h('p', {}, 'Todavía no tienes prendas para replicarla. La referencia queda guardada.'),
    boton('Borrar la referencia', intentar(async () => {
      if (!await preguntar('Borrar la referencia', 'Se quita de la app y deja de influir en las sugerencias. No se puede deshacer.', [['Borrar', true, 'fuerte']])) return;
      await db.borrar('refs', ref.id); s.cerrar(); await cambio();
    }), 'ancho'));
}

async function recibirCompartido() {
  const q = new URLSearchParams(location.search).get('compartido');
  if (!q) return;
  history.replaceState(null, '', location.pathname);
  e.tab = 'refs'; pintar();
  if (q === 'imagen') {
    const c = await caches.open('closet-compartido'), clave = new URL('compartido', location.href).href, r = await c.match(clave);
    if (r) { await c.delete(clave); return nuevaRef(await r.blob()); }
  }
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

// ---------- Ajustes y respaldo ----------

const aTexto = b => new Promise((si, no) => { const f = new FileReader(); f.onload = () => si(f.result); f.onerror = () => no(f.error); f.readAsDataURL(b); });

const exportar = intentar(async () => {
  const conFoto = xs => Promise.all(xs.map(async x => ({ ...x, foto: await aTexto(x.foto) })));
  const datos = { app: 'closet', version: 1, prendas: await conFoto(e.prendas), usos: e.usos, refs: await conFoto(e.refs) };
  const u = URL.createObjectURL(new Blob([JSON.stringify(datos)], { type: 'application/json' }));
  h('a', { href: u, download: `closet-${hoy()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  avisar('Copia creada en Descargas.');
});

const importar = intentar(async archivo => {
  let d;
  try { d = JSON.parse(await archivo.text()); } catch { throw new Error('ese archivo no es una copia de Clóset.'); }
  const hex = c => Array.isArray(c) && c.every(x => /^#[0-9a-f]{6}$/i.test(x)), fotoOk = f => typeof f === 'string' && /^data:image\/(webp|png|jpeg);base64,/.test(f);
  const prendaOk = p => typeof p.id === 'string' && fotoOk(p.foto) && hex(p.colores) && (p.pendiente || (Object.hasOwn(TIPOS, p.tipo) && p.colores.length));
  const refOk = r => typeof r.id === 'string' && fotoOk(r.foto) && Array.isArray(r.piezas) && r.piezas.every(p => Object.hasOwn(TIPOS, p.tipo) && hex(p.colores) && p.colores.length);
  const usoOk = u => /^\d{4}-\d\d-\d\d$/.test(u.fecha) && Array.isArray(u.prendas);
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
    h('section', { class: 'pila' }, h('h3', {}, 'Copia de seguridad'), h('p', {}, 'Tu clóset vive solo en este celular. Si borras los datos de Chrome, se pierde. Guarda una copia de vez en cuando.'), boton('Guardar una copia', exportar, 'fuerte ancho'), boton('Recuperar una copia', () => elegirCopia(), 'ancho')),
    h('section', { class: 'pila' }, h('h3', {}, 'Clima'), h('p', {}, 'Se consulta en Open-Meteo con tu ubicación redondeada a unos 11 km. Es lo único que sale del celular. Tus fotos no se envían a nadie.'), boton('Actualizar mi ubicación', intentar(async () => { await pedirUbicacion(); avisar('Ubicación actualizada.'); }), 'ancho')));
}
function elegirCopia() {
  const i = h('input', { type: 'file', accept: '.json,application/json' });
  i.addEventListener('change', () => i.files[0] && importar(i.files[0]));
  i.click();
}

// ---------- Arranque ----------

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
navigator.storage?.persist?.();
await cargar();
pintar();
recibirCompartido().catch(console.error);
verTiempo().catch(console.error);
let dia = hoy();
document.addEventListener('visibilitychange', () => { if (!document.hidden && dia !== hoy()) { dia = hoy(); cambio(); verTiempo().catch(console.error); } });
