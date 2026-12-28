// Reglas puras: sin DOM ni base de datos, para poder probarlas con node --test.

// lugar: dónde va en el outfit. usosMax: puestas antes de descansar 7 días; sin él, no hay límite.
export const TIPOS = {
  camiseta: { nombre: 'Camiseta', lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'cualquiera' },
  deportiva: { nombre: 'Camiseta deportiva', lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'calor' },
  polo: { nombre: 'Polo', lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'cualquiera' },
  camisa: { nombre: 'Camisa', lugar: 'arriba', grupo: 'camisa', nivel: 1, usosMax: 1, clima: 'cualquiera' },
  sueter: { nombre: 'Suéter', lugar: 'arriba', grupo: 'abrigo', nivel: 2, clima: 'frio' },
  hoodie: { nombre: 'Hoodie', lugar: 'arriba', grupo: 'abrigo', nivel: 2, clima: 'frio' },
  chaqueta: { nombre: 'Chaqueta', lugar: 'capa', grupo: 'abrigo', nivel: 3, clima: 'frio' },
  jean: { nombre: 'Jean', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  cargo: { nombre: 'Cargo', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  tela: { nombre: 'Pantalón de tela', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  jogger: { nombre: 'Jogger', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  short: { nombre: 'Short', lugar: 'abajo', grupo: 'corto', usosMax: 3, clima: 'calor' },
  tenis: { nombre: 'Tenis', lugar: 'pies', grupo: 'tenis', clima: 'cualquiera' },
  formales: { nombre: 'Zapatos formales', lugar: 'pies', grupo: 'cerrado', clima: 'cualquiera' },
  botas: { nombre: 'Botas', lugar: 'pies', grupo: 'cerrado', clima: 'cualquiera' },
  sandalias: { nombre: 'Sandalias o Crocs', lugar: 'pies', grupo: 'abierto', clima: 'calor' },
};
// estampado (sí/no) se conserva: lo usan las prendas registradas antes de que existiera el patrón.
export const PATRONES = { liso: 'Lisa', rayas: 'Rayas', cuadros: 'Cuadros', dibujo: 'Dibujo o logo' };
const FRASE_PATRON = { rayas: ' de rayas', cuadros: ' de cuadros', dibujo: ' con dibujo' };
export const LUGARES = ['capa', 'arriba', 'abajo', 'pies'];
export const NOMBRE_LUGAR = { capa: 'capa', arriba: 'prenda de arriba', abajo: 'pantalón o short', pies: 'zapatos' };

// ---------- Fechas (siempre AAAA-MM-DD en hora local) ----------

export function fechaLocal(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const dias = f => { const [a, m, d] = f.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5; };
export const diasEntre = (a, b) => dias(b) - dias(a);
export const sumarDias = (f, n) => new Date((dias(f) + n) * 864e5).toISOString().slice(0, 10);

// ---------- Descanso ----------

// usos: [{ fecha, prendas: [id] }]
export function fechasDe(id, usos, hasta) {
  return usos.filter(u => u.fecha <= hasta && u.prendas.includes(id)).map(u => u.fecha).sort();
}

// Puestas que aguanta antes de descansar: lo elegido para esa prenda (0 es sin límite) o lo normal de su tipo.
export const usosMax = p => (p.usosMax ?? TIPOS[p.tipo]?.usosMax) || Infinity;

// Puestas desde su último descanso. Siete días sin usarse reinician la cuenta.
export function puestas(prenda, usos, hoy) {
  const fechas = fechasDe(prenda.id, usos, hoy);
  if (!fechas.length || diasEntre(fechas.at(-1), hoy) >= 7) return 0;
  let cuenta = 1;
  for (let i = 1; i < fechas.length; i++) cuenta = diasEntre(fechas[i - 1], fechas[i]) >= 7 ? 1 : cuenta + 1;
  return cuenta;
}

// null si se puede usar hoy; si no, la fecha en que vuelve a estar libre.
export function descansaHasta(prenda, usos, hoy) {
  return puestas(prenda, usos, hoy) < usosMax(prenda) ? null : sumarDias(fechasDe(prenda.id, usos, hoy).at(-1), 7);
}

// ---------- Color ----------

export const COLORES = [
  ['blanco', '#f7f7f5'], ['crema', '#ece2c8'], ['gris claro', '#c4c4c4'], ['gris', '#868686'], ['gris oscuro', '#4a4a4a'], ['negro', '#161616'],
  ['beige', '#cdb28c'], ['café', '#6d4a30'], ['rojo', '#c4202b'], ['vinotinto', '#64182b'], ['rosado', '#eaa6b6'], ['naranja', '#e27a2c'],
  ['mostaza', '#cf9e27'], ['amarillo', '#f1d440'], ['verde', '#347c47'], ['verde oscuro', '#35553c'], ['verde oliva', '#66693a'], ['verde menta', '#a8d8bd'], ['verde azulado', '#286b6d'],
  ['celeste', '#9cc3e4'], ['azul claro', '#8faac2'], ['azul', '#2456ad'], ['azul medio', '#6681a3'], ['azul marino', '#1d2a4a'], ['morado', '#6b3f8c'], ['lila', '#bda6d8'],
].map(([nombre, hex]) => ({ nombre, hex }));

export function lab(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const distancia = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
export const nombreColor = hex => COLORES.reduce((m, c) => distancia(c.hex, hex) < distancia(m.hex, hex) ? c : m).nombre;

const color = p => p.colores[0];
function esNeutro(p) {
  const [L, a, b] = lab(color(p));
  return p.tipo === 'jean' || L < 18 || Math.hypot(a, b) < 14;
}

// 0 a 1: qué tan bien van dos prendas por color y estampado.
export function armonia(p, q) {
  const [L1, a1, b1] = lab(color(p)), [L2, a2, b2] = lab(color(q));
  const contraste = Math.min(Math.abs(L1 - L2) / 50, 1);
  const n = esNeutro(p) + esNeutro(q);
  let v;
  if (n === 2) v = .7 + .2 * contraste;
  else if (n === 1) v = .75 + .15 * contraste;
  else {
    let h = Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180 / Math.PI;
    if (h > 180) h = 360 - h;
    const fuerza = Math.min(Math.hypot(a1, b1), Math.hypot(a2, b2)) / 60;
    v = h < 25 ? .55 + .2 * contraste : h < 60 ? .55 : .5 - .3 * Math.min(fuerza, 1);
  }
  return p.estampado && q.estampado ? v - .35 : v;
}

// k-means sobre píxeles RGB [r,g,b,...]. Devuelve [{hex, peso}] de mayor a menor.
export function paleta(px, k = 3) {
  const n = px.length / 3;
  if (!n) return [];
  const orden = [...Array(n).keys()].sort((a, b) => (px[a * 3] + px[a * 3 + 1] + px[a * 3 + 2]) - (px[b * 3] + px[b * 3 + 1] + px[b * 3 + 2]));
  const centros = Array.from({ length: k }, (_, j) => { const i = orden[Math.floor((j + .5) / k * n)]; return [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]; });
  let suma;
  for (let vuelta = 0; vuelta < 15; vuelta++) {
    suma = centros.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let mejor = 0, dm = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (px[i * 3] - centros[j][0]) ** 2 + (px[i * 3 + 1] - centros[j][1]) ** 2 + (px[i * 3 + 2] - centros[j][2]) ** 2;
        if (d < dm) { dm = d; mejor = j; }
      }
      const s = suma[mejor]; s[0] += px[i * 3]; s[1] += px[i * 3 + 1]; s[2] += px[i * 3 + 2]; s[3]++;
    }
    suma.forEach((s, j) => { if (s[3]) centros[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return centros.map((c, j) => ({ hex: '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), peso: suma[j][3] / n }))
    .filter(c => c.peso > 0).sort((a, b) => b.peso - a.peso);
}

// ---------- Outfits ----------

// "camiseta blanca", "botas negras": los colores compuestos ("gris oscuro") no cambian.
function concordar(nombre, c) {
  if (!/^(blanc|negr|roj|amarill|morad|rosad)o$/.test(c)) return c;
  return (/^(cami|chaq|botas|sand|correa|medias)/i.test(nombre) ? c.slice(0, -1) + 'a' : c) + (/s$/.test(nombre) ? 's' : '');
}
export function describir(p) {
  const nombre = TIPOS[p.tipo].nombre.toLowerCase();
  const [uno, dos] = p.colores.map(c => concordar(nombre, nombreColor(c)));
  return `${nombre}${FRASE_PATRON[p.patron] ?? ''} ${uno}${FRASE_PATRON[p.patron] && dos && dos !== uno ? ' y ' + dos : ''}`;
}
const sirveOcasion = (p, ocasion) => p.ocasion === 'ambas' || p.ocasion === ocasion;
const sirveClima = (p, clima) => p.clima === 'cualquiera' || clima === 'templado' || p.clima === clima;
export const activas = closet => closet.filter(p => !p.archivada && !p.pendiente);
// Las que se pueden sugerir: la marca de "no disponible" guarda la fecha y al día siguiente ya no cuenta.
export const sugeribles = (closet, hoy) => activas(closet).filter(p => p.noDisponible !== hoy);
export const piezasDe = outfit => LUGARES.map(l => outfit.piezas[l]).filter(Boolean);
export const claveDe = outfit => piezasDe(outfit).map(p => p.id).join('|');

const puedeSerCapa = (p, base) => TIPOS[p.tipo].nivel > (TIPOS[base.tipo].nivel ?? 9) && TIPOS[p.tipo].nivel > 0;

// Con dos colores cuentan ambos. En rayas y cuadros da igual cuál se marcó como principal.
function distanciaColores(p, q) {
  const [a, b] = p.colores, [c, d] = q.colores;
  if (!b || !d) return distancia(a, c);
  const mezcla = (x, y) => .7 * distancia(a, x) + .3 * distancia(b, y);
  return ['rayas', 'cuadros'].includes(p.patron) ? Math.min(mezcla(c, d), mezcla(d, c)) : mezcla(c, d);
}

// 0 a 1: parecido entre la pieza de una referencia y una prenda. Primero el tipo, luego corte y estampado, luego color.
export function parecido(pieza, prenda) {
  const a = TIPOS[pieza.tipo], b = TIPOS[prenda.tipo];
  const tipo = pieza.tipo === prenda.tipo ? 1 : a.grupo === b.grupo ? .55 : .1;
  const corte = !pieza.corte || !prenda.corte || pieza.corte === prenda.corte ? 1 : 0;
  // Rayas con rayas vale todo; rayas con cuadros, o con un estampado sin detallar, la mitad.
  const estampado = !!pieza.estampado !== !!prenda.estampado ? 0 : !pieza.estampado || pieza.patron === prenda.patron ? 1 : .5;
  return .5 * tipo + .06 * corte + .08 * estampado + .36 * Math.max(0, 1 - distanciaColores(pieza, prenda) / 60);
}

// Reparte las piezas de una referencia. La capa es la que se marcó encima; si no hay marca y hay dos de arriba, la de más nivel.
export function repartir(piezas) {
  const r = {};
  const arriba = piezas.filter(p => ['arriba', 'capa'].includes(TIPOS[p.tipo].lugar)).sort((a, b) => TIPOS[a.tipo].nivel - TIPOS[b.tipo].nivel);
  const capa = arriba.findLast(p => p.capa) ?? (arriba[1] && arriba.at(-1)), base = arriba.find(p => p !== capa);
  if (base) r.arriba = base;
  if (capa) r.capa = capa;
  for (const l of ['abajo', 'pies']) { const p = piezas.find(x => TIPOS[x.tipo].lugar === l); if (p) r[l] = p; }
  return r;
}

function mejorRef(piezas, refs) {
  let mejor = null, valor = 0;
  for (const ref of refs) {
    const r = repartir(ref.piezas), lugares = Object.keys(r);
    if (!lugares.length) continue;
    const v = lugares.reduce((s, l) => s + (piezas[l] ? parecido(r[l], piezas[l]) : 0), 0) / lugares.length;
    if (v > valor) { valor = v; mejor = ref; }
  }
  return { ref: mejor, valor };
}

const PESOS = { 'arriba-abajo': .5, 'arriba-pies': .2, 'abajo-pies': .3, 'capa-arriba': .3, 'capa-abajo': .3, 'capa-pies': .1 };
function puntajeColor(piezas) {
  let s = 0, t = 0;
  for (const [par, w] of Object.entries(PESOS)) {
    const [a, b] = par.split('-').map(l => piezas[l]);
    if (a && b) { s += w * armonia(a, b); t += w; }
  }
  return t ? s / t : .5;
}

export function accesorio(piezas, ref, ocasion) {
  if (ref?.accesorios?.length) return `${ref.accesorios.join(', ').toLowerCase()}, como en tu referencia`;
  if (ocasion === 'formal') return 'reloj metálico';
  const visibles = Object.values(piezas).filter(Boolean);
  if (!visibles.some(p => !esNeutro(p))) return 'gorra de un color vivo para darle un punto de color';
  const calido = visibles.some(p => !esNeutro(p) && lab(color(p))[2] > 15);
  return calido ? 'reloj con correa café' : 'cadena o reloj plateado';
}

// Lo que va por debajo: camisetilla, correa y medias. Devuelve [{ que, color, hex, porque }].
export function complementos(piezas) {
  const { arriba, abajo, pies } = piezas, r = [];
  const pon = (que, c, porque) => r.push({ que, color: concordar(que, c), hex: COLORES.find(x => x.nombre === c).hex, porque });
  const L = p => lab(color(p))[0];
  if (arriba && arriba.tipo !== 'deportiva') {
    if (['hoodie', 'sueter', 'chaqueta'].includes(arriba.tipo)) pon('Camisetilla', 'blanco', 'se ve bien si asoma en el cuello');
    else if (L(arriba) > 75) pon('Camisetilla', 'gris claro', 'debajo de una prenda clara, la blanca se marca más');
    else if (L(arriba) < 35) pon('Camisetilla', 'negro', 'no se nota debajo de una prenda oscura');
    else pon('Camisetilla', 'blanco', 'va con cualquier color medio');
  }
  const tonoCafe = pies && ['café', 'beige', 'mostaza'].includes(nombreColor(color(pies)));
  if (abajo && ['jean', 'cargo', 'tela'].includes(abajo.tipo)) pon('Correa', tonoCafe ? 'café' : 'negro', tonoCafe || (pies && L(pies) < 35) ? 'del tono de los zapatos' : 'combina con todo');
  if (pies && pies.tipo !== 'sandalias') {
    if (pies.tipo === 'tenis') L(pies) > 60 ? pon('Medias', 'blanco', 'se pierden con los tenis claros') : pon('Medias', 'negro', 'se pierden con los tenis oscuros');
    else { const c = abajo ? nombreColor(color(abajo)) : 'negro'; pon('Medias', ['azul marino', 'gris oscuro', 'café'].includes(c) ? c : 'negro', 'alargan la pierna si siguen el pantalón'); }
  }
  return r;
}

function terminar(piezas, { usos, hoy, refs = [], ocasion }) {
  const { ref, valor } = mejorRef(piezas, refs);
  const avisos = [];
  for (const p of Object.values(piezas).filter(Boolean)) {
    const hasta = descansaHasta(p, usos, hoy);
    if (hasta) avisos.push({ id: p.id, hasta });
  }
  return { piezas, avisos, complementos: complementos(piezas), accesorio: accesorio(piezas, valor > .75 ? ref : null, ocasion) };
}

// Prendas válidas para un lugar. Si todas descansan, deja solo la que lleva más tiempo sin usarse.
function disponibles(lista, usos, hoy) {
  const libres = lista.filter(p => !descansaHasta(p, usos, hoy));
  if (libres.length || !lista.length) return libres;
  const ultimo = p => fechasDe(p.id, usos, hoy).at(-1) ?? '';
  return [lista.reduce((m, p) => ultimo(p) < ultimo(m) ? p : m)];
}

// opciones: { closet, usos, hoy, ocasion, clima, refs, fija, vistos: Set, n }
export function armar({ closet, usos, hoy, ocasion, clima, refs = [], fija = null, vistos = new Set(), n = 3 }) {
  const aptas = sugeribles(closet, hoy).filter(p => p.id !== fija?.id && sirveOcasion(p, ocasion) && sirveClima(p, clima));
  const lugarFija = fija && TIPOS[fija.tipo].lugar;
  const op = {};
  for (const l of ['arriba', 'abajo', 'pies']) op[l] = l === lugarFija ? [fija] : disponibles(aptas.filter(p => TIPOS[p.tipo].lugar === l), usos, hoy);
  const falta = ['arriba', 'abajo', 'pies'].filter(l => !op[l].length);
  if (falta.length === 3) return { outfits: [], falta };

  const frescura = new Map();
  const fresco = p => {
    if (!frescura.has(p.id)) { const u = fechasDe(p.id, usos, hoy).at(-1); frescura.set(p.id, u ? Math.min(diasEntre(u, hoy), 30) / 30 : 1); }
    return frescura.get(p.id);
  };
  const o = l => op[l].length ? op[l] : [null];
  let todos = [];
  for (const arriba of o('arriba')) for (const abajo of o('abajo')) for (const pies of o('pies')) {
    const piezas = { arriba, abajo, pies };
    const f = Object.values(piezas).filter(Boolean);
    todos.push({ piezas, v: puntajeColor(piezas) + .08 * f.reduce((s, p) => s + fresco(p), 0) / f.length });
  }
  // Las referencias cuestan más de calcular: solo sobre los mejores por color.
  todos = todos.sort((a, b) => b.v - a.v).slice(0, 600);

  const capas = lugarFija === 'capa' ? [fija] : clima === 'frio' ? aptas.filter(p => TIPOS[p.tipo].nivel >= 2) : [];
  for (const t of todos) {
    const base = t.piezas.arriba;
    if (capas.length && base) {
      const c = capas.filter(p => puedeSerCapa(p, base)).map(p => ({ p, v: puntajeColor({ ...t.piezas, capa: p }) })).sort((a, b) => b.v - a.v)[0];
      if (c) t.piezas = { capa: c.p, ...t.piezas };
    } else if (lugarFija === 'capa') t.piezas = { capa: fija, ...t.piezas };
    t.v += .8 * mejorRef(t.piezas, refs).valor;
    t.clave = claveDe(t);
  }
  todos = todos.filter(t => !vistos.has(t.clave));

  const elegidos = [];
  while (elegidos.length < n && todos.length) {
    const nota = t => t.v - elegidos.reduce((s, e) => s + (e.piezas.arriba === t.piezas.arriba ? .25 : 0) + (e.piezas.abajo === t.piezas.abajo ? .15 : 0) + (e.piezas.pies === t.piezas.pies ? .05 : 0), 0);
    const mejor = todos.reduce((m, t) => nota(t) > nota(m) ? t : m);
    elegidos.push(mejor);
    todos.splice(todos.indexOf(mejor), 1);
  }
  return { outfits: elegidos.map(t => terminar(t.piezas, { usos, hoy, refs, ocasion })), falta };
}

// Prendas para poner en un lugar del outfit, de mejor a peor, dejando el resto igual.
export function alternativas(outfit, lugar, { closet, usos, hoy, ocasion, clima }) {
  const base = outfit.piezas.arriba;
  return sugeribles(closet, hoy)
    .filter(p => lugar === 'capa' ? base && puedeSerCapa(p, base) : TIPOS[p.tipo].lugar === lugar)
    .filter(p => !piezasDe(outfit).some(x => x.id === p.id))
    .filter(p => (!ocasion || sirveOcasion(p, ocasion)) && (!clima || sirveClima(p, clima)))
    .map(p => ({ prenda: p, hasta: descansaHasta(p, usos, hoy), v: puntajeColor({ ...outfit.piezas, [lugar]: p }) }))
    .sort((a, b) => !!a.hasta - !!b.hasta || b.v - a.v);
}
export const cambiar = (outfit, lugar, prenda, ctx) => terminar({ ...outfit.piezas, [lugar]: prenda }, ctx);

// Lo más parecido a una referencia con lo que hay en el clóset.
export function replicar(ref, { closet, usos, hoy, ocasion = 'casual' }) {
  const pide = repartir(ref.piezas), piezas = {}, notas = [];
  const usadas = new Set();
  for (const l of ['arriba', 'capa', 'abajo', 'pies'].filter(l => pide[l])) {
    const pieza = pide[l];
    const debajo = l === 'arriba' && pide.capa ? p => TIPOS[p.tipo].nivel < TIPOS[pide.capa.tipo].nivel : () => true; // si no, no cabría la capa encima
    const lista = sugeribles(closet, hoy).filter(p => !usadas.has(p.id) && debajo(p))
      .filter(p => l === 'capa' ? (piezas.arriba ? puedeSerCapa(p, piezas.arriba) : TIPOS[p.tipo].nivel > 0) : l === 'arriba' ? TIPOS[p.tipo].lugar === 'arriba' || p.tipo === pieza.tipo : TIPOS[p.tipo].lugar === l)
      .map(p => ({ p, v: parecido(pieza, p), hasta: descansaHasta(p, usos, hoy) })).sort((a, b) => b.v - a.v);
    if (!lista.length) { notas.push({ lugar: l, clase: 'falta', pieza }); continue; }
    const e = lista.find(x => !x.hasta) ?? lista.find(x => x.p === disponibles(lista.map(y => y.p), usos, hoy)[0]);
    piezas[l] = e.p; usadas.add(e.p.id);
    if (e.p.tipo !== pieza.tipo || distancia(color(e.p), color(pieza)) > 25) notas.push({ lugar: l, clase: 'reemplazo', pieza, prenda: e.p });
    if (lista[0].hasta && lista[0] !== e && lista[0].v - e.v > .05) notas.push({ lugar: l, clase: 'descansa', prenda: lista[0].p, hasta: lista[0].hasta });
  }
  // Si el pin no muestra los zapatos, por ejemplo, se completa por color.
  for (const l of ['arriba', 'abajo', 'pies'].filter(l => !pide[l])) {
    const lista = disponibles(sugeribles(closet, hoy).filter(p => TIPOS[p.tipo].lugar === l && sirveOcasion(p, ocasion) && (l !== 'arriba' || !piezas.capa || puedeSerCapa(piezas.capa, p))), usos, hoy);
    if (lista.length) piezas[l] = lista.reduce((m, p) => puntajeColor({ ...piezas, [l]: p }) > puntajeColor({ ...piezas, [l]: m }) ? p : m);
    else notas.push({ lugar: l, clase: 'falta' });
  }
  return { ...terminar(piezas, { usos, hoy, refs: [ref], ocasion }), notas };
}

export function busquedaPinterest(prenda, closet) {
  const otro = TIPOS[prenda.tipo].lugar === 'abajo' ? 'arriba' : 'abajo';
  const par = activas(closet).filter(p => TIPOS[p.tipo].lugar === otro).sort((a, b) => armonia(prenda, b) - armonia(prenda, a))[0];
  const texto = ['outfit hombre', describir(prenda), par && describir(par)].filter(Boolean).join(' ');
  return 'https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(texto);
}
