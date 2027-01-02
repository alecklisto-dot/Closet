// Reglas puras: sin DOM ni base de datos, para poder probarlas con node --test.

// lugar: dónde va en el outfit. usosMax: puestas antes de descansar 7 días; sin él, no hay límite.
// deporte: 2 es ropa de deporte; 1, ropa normal que la completa. ocasion: la de fábrica, si no es casual.
export const TIPOS = {
  camiseta: { nombre: 'Camiseta', deporte: 1, lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'cualquiera' },
  deportiva: { nombre: 'Camiseta deportiva', deporte: 2, lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'calor' },
  polo: { nombre: 'Polo', lugar: 'arriba', grupo: 'camiseta', nivel: 0, usosMax: 1, clima: 'cualquiera' },
  camisa: { nombre: 'Camisa', lugar: 'arriba', grupo: 'camisa', nivel: 1, usosMax: 1, clima: 'cualquiera' },
  sueter: { nombre: 'Suéter', lugar: 'arriba', grupo: 'abrigo', nivel: 2, clima: 'frio' },
  hoodie: { nombre: 'Hoodie', deporte: 1, lugar: 'arriba', grupo: 'abrigo', nivel: 2, clima: 'frio' },
  buzo: { nombre: 'Hoodie sin capucha', deporte: 1, lugar: 'arriba', grupo: 'abrigo', nivel: 2, clima: 'frio' },
  chaqueta: { nombre: 'Chaqueta', lugar: 'capa', grupo: 'abrigo', nivel: 3, clima: 'frio' },
  jean: { nombre: 'Jean', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  cargo: { nombre: 'Cargo', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  tela: { nombre: 'Pantalón de tela', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  jogger: { nombre: 'Jogger', deporte: 1, lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  sudadera: { nombre: 'Sudadera', deporte: 2, ocasion: 'deporte', lugar: 'abajo', grupo: 'largo', usosMax: 3, clima: 'cualquiera' },
  short: { nombre: 'Short', lugar: 'abajo', grupo: 'corto', usosMax: 3, clima: 'calor' },
  pantaloneta: { nombre: 'Pantaloneta deportiva', deporte: 2, ocasion: 'deporte', lugar: 'abajo', grupo: 'corto', usosMax: 3, clima: 'calor' },
  tenis: { nombre: 'Tenis', deporte: 2, lugar: 'pies', grupo: 'tenis', clima: 'cualquiera' },
  formales: { nombre: 'Zapatos formales', ocasion: 'formal', lugar: 'pies', grupo: 'cerrado', clima: 'cualquiera' },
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

// usos: [{ fecha, prendas: [id], outfits: [{ ocasion, prendas: [id] }] }]. prendas junta las de todos los outfits sin repetir:
// de ahí sale una puesta por día. Los días anotados antes de separar outfits no traen esa lista.
export const outfitsDe = (uso, closet) => (uso?.outfits ?? (uso ? [{ prendas: uso.prendas }] : [])).flatMap(o => separar(o, closet));

// Antes, al sumar un outfit sus prendas quedaban detrás de las del anterior, siempre de arriba a los pies: al volver a una
// prenda de arriba empieza otro. Solo se separa si todos salen completos; si no, no hay cómo saberlo y queda junto.
function separar(o, closet) {
  const grupos = [[]], lugar = id => { const l = TIPOS[closet.find(p => p.id === id)?.tipo]?.lugar; return l === 'capa' ? 'arriba' : l; };
  const orden = ['arriba', 'abajo', 'pies'];
  let antes = 0;
  for (const id of o.prendas) {
    const n = orden.indexOf(lugar(id));
    if (n < 0) return [o];
    if (n < antes) grupos.push([]);
    grupos.at(-1).push(id); antes = n;
  }
  const completo = g => { const [a, b, c] = orden.map(l => g.filter(id => lugar(id) === l).length); return a > 0 && a < 3 && b === 1 && c === 1; };
  return grupos.length > 1 && grupos.every(completo) ? grupos.map(prendas => ({ ...o, prendas })) : [o];
}
export function registroDe(fecha, outfits) {
  const con = outfits.filter(o => o.prendas.length);
  return { fecha, prendas: [...new Set(con.flatMap(o => o.prendas))], outfits: con };
}

export function fechasDe(id, usos, hasta) {
  return usos.filter(u => u.fecha <= hasta && u.prendas.includes(id)).map(u => u.fecha).sort();
}

// Puestas que aguanta antes de descansar: lo elegido para esa prenda (0 es sin límite) o lo normal de su tipo.
export const usosMax = p => (p.usosMax ?? TIPOS[p.tipo]?.usosMax) || Infinity;

// Como descansaHasta, pero cuenta también lo apartado por hoy, que vuelve mañana.
export const ocupadaHasta = (p, usos, hoy) => descansaHasta(p, usos, hoy) ?? (p.noDisponible === hoy ? sumarDias(hoy, 1) : null);

// Como queda al marcarla limpia: lavada es el día en que empezó el periodo, y lo usado hasta entonces ya no cuenta.
export const limpia = (p, usos, hoy) => ({ ...p, lavada: sumarDias(descansaHasta(p, usos, hoy), -7), lavando: undefined });

// Días en que se usó desde su último lavado. lavando y lavada guardan el día en que se puso a lavar.
export function usosSinLavar(p, usos, hoy) {
  const lavado = [p.lavando, p.lavada].filter(Boolean).sort().at(-1) ?? '';
  return fechasDe(p.id, usos, hoy).filter(f => f > lavado);
}

// Puestas desde su último descanso o lavado. Siete días sin usarse reinician la cuenta.
export function puestas(prenda, usos, hoy) {
  const fechas = usosSinLavar(prenda, usos, hoy);
  if (!fechas.length || diasEntre(fechas.at(-1), hoy) >= 7) return 0;
  let cuenta = 1;
  for (let i = 1; i < fechas.length; i++) cuenta = diasEntre(fechas[i - 1], fechas[i]) >= 7 ? 1 : cuenta + 1;
  return cuenta;
}

// Devuelve cuándo vuelve, o null si no se está lavando.
export function lavandoHasta(prenda, hoy) {
  const vuelve = prenda.lavando && sumarDias(prenda.lavando, 7);
  return vuelve > hoy ? vuelve : null;
}

// Descanso y lavado son el mismo periodo de 7 días: empieza al llegar al límite de usos o al marcarla a lavar.
// null si se puede usar hoy; si no, la fecha en que vuelve a estar libre.
export function descansaHasta(prenda, usos, hoy) {
  const porUso = puestas(prenda, usos, hoy) < usosMax(prenda) ? null : sumarDias(fechasDe(prenda.id, usos, hoy).at(-1), 7);
  return [porUso, lavandoHasta(prenda, hoy)].filter(Boolean).sort().at(-1) ?? null;
}

// ---------- Color ----------

export const COLORES = [
  ['blanco', '#f7f7f5'], ['crema', '#ece2c8'], ['gris claro', '#c4c4c4'], ['gris', '#868686'], ['gris oscuro', '#4a4a4a'], ['negro', '#161616'],
  ['beige', '#cdb28c'], ['café', '#6d4a30'], ['rojo', '#c4202b'], ['vinotinto', '#64182b'], ['rosado', '#eaa6b6'], ['naranja', '#e27a2c'],
  ['mostaza', '#cf9e27'], ['amarillo', '#f1d440'], ['verde', '#347c47'], ['verde oscuro', '#35553c'], ['verde oliva', '#66693a'], ['verde menta', '#a8d8bd'], ['verde azulado', '#286b6d'],
  ['celeste', '#9cc3e4'], ['azul claro', '#8faac2'], ['azul', '#2456ad'], ['azul medio', '#6681a3'], ['azul marino', '#1d2a4a'], ['morado', '#6b3f8c'], ['lila', '#bda6d8'],
].map(([nombre, hex]) => ({ nombre, hex }));

const labs = new Map(); // al armar outfits se piden los mismos colores miles de veces
export function lab(hex) {
  if (!labs.has(hex)) labs.set(hex, aLab(hex));
  return labs.get(hex);
}
function aLab(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const distancia = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
export const nombreColor = hex => COLORES.reduce((m, c) => distancia(c.hex, hex) < distancia(m.hex, hex) ? c : m).nombre;

const color = p => p.colores[0];
// Naranja, amarillo y tierra. Opuestos de verdad son uno de estos y un azul, morado o azulado; verde y azul solo parecen lejos en Lab.
const calido = (a, b) => { const tono = Math.atan2(b, a) * 180 / Math.PI; return tono > 45 && tono < 112; };
function esNeutro(p) {
  const [L, a, b] = lab(color(p)), croma = Math.hypot(a, b);
  const tierra = croma < 32 && calido(a, b); // beige, café y oliva visten como neutros
  return p.tipo === 'jean' || L < 18 || croma < 14 || tierra;
}

// v, de 0 a 1: qué tan bien van dos prendas por color y estampado. clase: por qué; de ahí sale la explicación.
function relacion(p, q) {
  const [L1, a1, b1] = lab(color(p)), [L2, a2, b2] = lab(color(q));
  const contraste = Math.min(Math.abs(L1 - L2) / 50, 1);
  const n = esNeutro(p) + esNeutro(q);
  let v, clase;
  if (n === 2) { v = .7 + .2 * contraste; clase = 'neutros'; }
  else if (n === 1) { v = .75 + .15 * contraste; clase = 'acento'; }
  else {
    let h = Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180 / Math.PI;
    if (h > 180) h = 360 - h;
    const fuerza = Math.min(Math.hypot(a1, b1), Math.hypot(a2, b2)) / 60;
    if (h < 25) { v = .55 + .2 * contraste; clase = 'tonos'; }
    else if (h < 60) { v = .55; clase = 'vecinos'; }
    else if (h > 130 && (calido(a1, b1) || calido(a2, b2))) { v = .6 - .15 * Math.min(fuerza, 1); clase = 'opuestos'; }
    else { v = .5 - .3 * Math.min(fuerza, 1); clase = fuerza < .5 ? 'suaves' : 'choque'; }
  }
  return { v: p.estampado && q.estampado ? v - .35 : v, clase, contraste };
}
export const armonia = (p, q) => relacion(p, q).v;

const PALETA = { choque: 'Mezcla arriesgada', suaves: 'Colores apagados', opuestos: 'Colores opuestos', vecinos: 'Colores vecinos', tonos: 'Tono sobre tono' };
function razon(p, q) {
  const { clase, contraste } = relacion(p, q), c = x => nombreColor(color(x));
  const [neutro, otro] = esNeutro(p) ? [p, q] : [q, p];
  const texto = {
    neutros: contraste > .5 ? 'los dos son neutros, y el claro con el oscuro se separan bien' : 'son neutros de un tono parecido, así que se ve sobrio y parejo',
    acento: `el ${neutro.tipo === 'jean' ? 'jean' : c(neutro)} hace de neutro y deja que resalte el ${c(otro)}`,
    tonos: contraste > .4 ? 'es el mismo color en claro y oscuro' : 'son casi el mismo tono y se ven como un conjunto',
    vecinos: 'son colores vecinos: pasan de uno a otro sin cortar',
    opuestos: 'son colores opuestos y cada uno hace resaltar al otro',
    suaves: 'son colores distintos, pero apagados, y no compiten',
    choque: 'los dos colores son fuertes y compiten; es lo más arriesgado del outfit',
  }[clase];
  return `${describir(p)} con ${describir(q)}: ${texto}${p.estampado && q.estampado ? '. Además, dos estampados juntos se roban la atención' : ''}.`;
}

// { paleta, razones }: por qué van (o no) los colores de un outfit. null si hay menos de dos prendas.
export function explicar(piezas) {
  const ps = LUGARES.map(l => piezas[l]).filter(Boolean);
  if (ps.length < 2) return null;
  const pares = Object.keys(PESOS).map(k => [k, ...k.split('-').map(l => piezas[l])]).filter(([, p, q]) => p && q);
  const clases = pares.map(([, p, q]) => relacion(p, q).clase);
  const vivos = ps.filter(p => !esNeutro(p)).length;
  const manda = Object.keys(PALETA).find(c => clases.includes(c));
  const paleta = vivos > 1 ? PALETA[manda] : vivos ? 'Neutros con un color' : 'Solo neutros';
  // Las parejas que se tocan siempre se explican; las demás, solo si son las que dan nombre a la paleta.
  const razones = pares.filter(([k], i) => ['arriba-abajo', 'abajo-pies', 'capa-arriba'].includes(k) || clases[i] === manda).map(([, p, q]) => razon(p, q));
  return { paleta, razones };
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

// Cuánto separar los tonos de la prenda y de su fondo, [[r,g,b], …] cada uno, para que el modelo los distinga: gris sobre gris
// sube hasta 4 veces; con colores ya distintos, o un fondo estampado que se saturaría, k queda en 1.
export function contraste(prenda, fondo) {
  if (!prenda.length || !fondo.length) return { k: 1, medio: [128, 128, 128] };
  const mitad = (xs, c) => xs.map(x => x[c]).sort((a, b) => a - b)[xs.length >> 1];
  const a = [0, 1, 2].map(c => mitad(prenda, c)), b = [0, 1, 2].map(c => mitad(fondo, c)), medio = a.map((v, c) => (v + b[c]) / 2);
  const lejos = [...prenda, ...fondo].map(x => Math.max(...x.map((v, c) => Math.abs(v - medio[c])))).sort((x, y) => x - y);
  const separa = 60 / Math.max(1, ...a.map((v, c) => Math.abs(v - b[c]))), cabe = 127 / Math.max(1, lejos[Math.floor(lejos.length * .95)]);
  return { k: Math.min(4, Math.max(1, Math.min(separa, cabe))), medio };
}

// ---------- Outfits ----------

// "camiseta blanca", "botas negras": los colores compuestos ("gris oscuro") no cambian.
function concordar(nombre, c) {
  if (!/^(blanc|negr|roj|amarill|morad|rosad)o$/.test(c)) return c;
  return (/^(cami|chaq|botas|sand|correa|medias|sudadera|pantaloneta)/i.test(nombre) ? c.slice(0, -1) + 'a' : c) + (/s$/.test(nombre) ? 's' : '');
}
export function describir(p) {
  const nombre = TIPOS[p.tipo].nombre.toLowerCase();
  const [uno, dos] = p.colores.map(c => concordar(nombre, nombreColor(c)));
  return `${nombre}${FRASE_PATRON[p.patron] ?? ''} ${uno}${FRASE_PATRON[p.patron] && dos && dos !== uno ? ' y ' + dos : ''}`;
}
const sirveOcasion = (p, ocasion) => p.ocasion === ocasion || (ocasion === 'deporte' ? p.ocasion !== 'formal' && !!TIPOS[p.tipo].deporte : p.ocasion === 'ambas');
// En Deporte va primero la ropa deportiva; la normal solo completa.
const esDeportiva = p => TIPOS[p.tipo].deporte === 2 || p.ocasion === 'deporte';
const gusto = (ps, ocasion) => ocasion === 'deporte' ? .5 * ps.filter(esDeportiva).length / ps.length : 0;
const sirveClima = (p, clima) => p.clima === 'cualquiera' || clima === 'templado' || p.clima === clima;
export const activas = closet => closet.filter(p => !p.archivada && !p.pendiente);
// Las que hoy no se pueden sugerir: la marca de "no disponible" guarda la fecha y al día siguiente ya no cuenta.
export const apartada = (p, hoy) => p.noDisponible === hoy || !!lavandoHasta(p, hoy);
export const sugeribles = (closet, hoy) => activas(closet).filter(p => !apartada(p, hoy));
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

// armar() lo deja hecho (reparto) porque compara cada referencia cientos de veces.
const repartoDe = ref => ref.reparto ?? repartir(ref.piezas);
function mejorRef(piezas, refs) {
  let mejor = null, valor = 0;
  for (const ref of refs) {
    const r = repartoDe(ref), lugares = Object.keys(r);
    if (!lugares.length) continue;
    const v = lugares.reduce((s, l) => s + (piezas[l] ? parecido(r[l], piezas[l]) : 0), 0) / lugares.length;
    if (v > valor) { valor = v; mejor = ref; }
  }
  return { ref: mejor, valor };
}

// La ropa de deporte abajo no va con camisa ni zapatos de vestir, aunque el color cuadre.
const chocaDeporte = (arriba, capa, abajo, pies) => ['pantaloneta', 'sudadera'].includes(abajo?.tipo) && (arriba?.tipo === 'camisa' || capa?.tipo === 'camisa' || ['formales', 'botas'].includes(pies?.tipo));
const PESOS = { 'arriba-abajo': .5, 'arriba-pies': .2, 'abajo-pies': .3, 'capa-arriba': .3, 'capa-abajo': .3, 'capa-pies': .1 };
function puntajeColor(piezas) {
  let s = 0, t = 0;
  for (const [par, w] of Object.entries(PESOS)) {
    const [a, b] = par.split('-').map(l => piezas[l]);
    if (a && b) { s += w * armonia(a, b); t += w; }
  }
  return (t ? s / t : .5) - (chocaDeporte(piezas.arriba, piezas.capa, piezas.abajo, piezas.pies) ? .25 : 0);
}

// Un choque de color se perdona si esas dos prendas se parecen a las de una misma referencia guardada.
function choques(piezas, refs) {
  const hay = Object.keys(PESOS).map(k => k.split('-')).filter(([a, b]) => piezas[a] && piezas[b] && relacion(piezas[a], piezas[b]).clase === 'choque');
  const enRef = par => refs.some(ref => { const r = repartoDe(ref); return par.every(l => r[l] && parecido(r[l], piezas[l]) > .8); });
  return { hay: hay.length > 0, sinRef: hay.some(par => !enRef(par)) };
}

export function accesorio(piezas, ref, ocasion) {
  if (ref?.accesorios?.length) return `${ref.accesorios.join(', ').toLowerCase()}, como en tu referencia`;
  if (ocasion === 'formal') return 'reloj metálico';
  if (ocasion === 'deporte') return 'reloj deportivo o gorra';
  const visibles = Object.values(piezas).filter(Boolean);
  if (visibles.some(p => p.tipo !== 'jean' && lab(color(p))[0] >= 18 && lab(color(p))[2] > 15)) return 'reloj con correa café'; // algo cálido
  return visibles.some(p => !esNeutro(p)) ? 'cadena o reloj plateado' : 'gorra de un color vivo para darle un punto de color';
}

// Lo que va por debajo: camisetilla, correa y medias. Devuelve [{ que, color, hex, porque }].
export function complementos(piezas, ocasion) {
  const { abajo, pies } = piezas, arriba = piezas.arriba ?? piezas.capa, r = [];
  const pon = (que, c, porque) => r.push({ que, color: concordar(que, c), hex: COLORES.find(x => x.nombre === c).hex, porque });
  const L = p => lab(color(p))[0];
  if (arriba) {
    if (['hoodie', 'buzo', 'sueter', 'chaqueta'].includes(arriba.tipo)) pon('Camisetilla', 'blanco', 'se ve bien si asoma en el cuello');
    else if (L(arriba) > 75) pon('Camisetilla', 'gris claro', 'debajo de una prenda clara, la blanca se marca más');
    else if (L(arriba) < 35) pon('Camisetilla', 'negro', 'no se nota debajo de una prenda oscura');
    else pon('Camisetilla', 'blanco', 'va con cualquier color medio');
  }
  const tonoCafe = pies && ['café', 'beige', 'mostaza'].includes(nombreColor(color(pies)));
  if (ocasion !== 'deporte' && abajo && ['jean', 'cargo', 'tela'].includes(abajo.tipo)) pon('Correa', tonoCafe ? 'café' : 'negro', tonoCafe || (pies && L(pies) < 35) ? 'del tono de los zapatos' : 'combina con todo');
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
    const hasta = ocupadaHasta(p, usos, hoy);
    if (hasta) avisos.push({ id: p.id, hasta });
  }
  const colores = explicar(piezas), c = choques(piezas, refs);
  if (c.hay && !c.sinRef) colores.paleta += ', como en tu referencia';
  return { piezas, avisos, ocasion, colores, complementos: complementos(piezas, ocasion), accesorio: accesorio(piezas, valor > .75 ? ref : null, ocasion) };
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
  refs = refs.map(r => ({ ...r, reparto: repartir(r.piezas) }));
  const pedidas = refs.map(r => r.reparto), afines = new Map();
  const afin = (l, p) => {
    if (!afines.has(p.id)) afines.set(p.id, Math.max(0, ...pedidas.filter(r => r[l]).map(r => parecido(r[l], p))));
    return afines.get(p.id);
  };
  const o = l => op[l].length ? op[l] : [null];
  const [as, bs, cs] = ['arriba', 'abajo', 'pies'].map(o), cuantas = 3 - falta.length;
  // Con 100 prendas hay decenas de miles de combinaciones: cada pareja se puntúa una vez y aquí solo se suman números.
  const tabla = (xs, ys, l1, l2) => xs.map(p => ys.map(q => p && q ? PESOS[`${l1}-${l2}`] * armonia(p, q) : 0));
  const ab = tabla(as, bs, 'arriba', 'abajo'), ac = tabla(as, cs, 'arriba', 'pies'), bc = tabla(bs, cs, 'abajo', 'pies');
  const peso = (as[0] && bs[0] ? PESOS['arriba-abajo'] : 0) + (as[0] && cs[0] ? PESOS['arriba-pies'] : 0) + (bs[0] && cs[0] ? PESOS['abajo-pies'] : 0);
  const deportiva = p => ocasion === 'deporte' && p && esDeportiva(p) ? 1 : 0;
  const extra = (xs, l) => xs.map(p => ({ fresco: p ? fresco(p) : 0, afin: p ? afin(l, p) : 0, deporte: deportiva(p) }));
  const ea = extra(as, 'arriba'), eb = extra(bs, 'abajo'), ec = extra(cs, 'pies');
  const vs = new Float64Array(as.length * bs.length * cs.length), previos = new Float64Array(vs.length);
  let n3 = 0;
  for (let i = 0; i < as.length; i++) for (let j = 0; j < bs.length; j++) for (let k = 0; k < cs.length; k++, n3++) {
    const color = (peso ? (ab[i][j] + ac[i][k] + bc[j][k]) / peso : .5) - (chocaDeporte(as[i], null, bs[j], cs[k]) ? .25 : 0);
    vs[n3] = color + .5 * (ea[i].deporte + eb[j].deporte + ec[k].deporte) / cuantas + .08 * (ea[i].fresco + eb[j].fresco + ec[k].fresco) / cuantas;
    previos[n3] = vs[n3] + .8 * (ea[i].afin + eb[j].afin + ec[k].afin) / cuantas;
  }
  // Comparar con cada referencia cuesta más: solo sobre los mejores por color y parecido prenda a prenda.
  const corte = vs.length > 600 ? previos.slice().sort()[vs.length - 600] : -Infinity;
  let todos = [];
  for (let i = 0; i < vs.length; i++) if (previos[i] >= corte) {
    const k = i % cs.length, j = (i - k) / cs.length % bs.length;
    todos.push({ piezas: { arriba: as[Math.floor(i / (bs.length * cs.length))], abajo: bs[j], pies: cs[k] }, v: vs[i], previo: previos[i] });
  }
  todos = todos.sort((a, b) => b.previo - a.previo).slice(0, 600);

  // Camisa abierta sobre camiseta: otra opción más. El +.05, con el descuento al elegir, deja cerca de una por tanda.
  if (clima === 'templado' && ocasion === 'casual' && lugarFija !== 'capa') {
    const libres = tipo => aptas.filter(p => p.tipo === tipo && !descansaHasta(p, usos, hoy));
    const camisas = libres('camisa'), camisetas = fija?.tipo === 'camisa' ? libres('camiseta') : [];
    todos.push(...todos.flatMap(({ piezas, v }) => {
      const pares = piezas.arriba?.tipo === 'camiseta' ? camisas.map(capa => ({ capa, ...piezas })) : piezas.arriba?.tipo === 'camisa' ? camisetas.map(arriba => ({ ...piezas, capa: piezas.arriba, arriba })) : [];
      const m = pares.map(x => ({ piezas: x, c: puntajeColor(x) })).sort((a, b) => b.c - a.c)[0];
      return m ? [{ piezas: m.piezas, v: v - puntajeColor(piezas) + m.c + .05 }] : [];
    }));
  }

  const capas = lugarFija === 'capa' ? [fija] : clima === 'frio' ? aptas.filter(p => TIPOS[p.tipo].nivel >= 2) : [];
  for (const t of todos) {
    const base = t.piezas.arriba;
    if (capas.length && base) {
      const c = capas.filter(p => puedeSerCapa(p, base)).map(p => ({ p, v: puntajeColor({ ...t.piezas, capa: p }) })).sort((a, b) => b.v - a.v)[0];
      if (c) t.piezas = { capa: c.p, ...t.piezas };
    } else if (lugarFija === 'capa') t.piezas = { capa: fija, ...t.piezas };
    t.v += .8 * mejorRef(t.piezas, refs).valor;
    if (choques(t.piezas, refs).sinRef) t.v -= 5; // al final de la fila: solo sale si no queda otra
    t.clave = claveDe(t);
  }
  todos = todos.filter(t => !vistos.has(t.clave));

  const elegidos = [];
  while (elegidos.length < n && todos.length) {
    const nota = t => t.v - elegidos.reduce((s, e) => s + (e.piezas.arriba === t.piezas.arriba ? .25 : 0) + (e.piezas.abajo === t.piezas.abajo ? .15 : 0) + (e.piezas.pies === t.piezas.pies ? .05 : 0) + (e.piezas.capa?.tipo === 'camisa' && t.piezas.capa?.tipo === 'camisa' ? .2 : 0), 0);
    const mejor = todos.reduce((m, t) => nota(t) > nota(m) ? t : m);
    elegidos.push(mejor);
    todos.splice(todos.indexOf(mejor), 1);
  }
  return { outfits: elegidos.map(t => terminar(t.piezas, { usos, hoy, refs, ocasion })), falta };
}

// Prendas para poner en un lugar del outfit, de mejor a peor, dejando el resto igual.
// todas: incluye lo que se está lavando y lo apartado por hoy, para replicar referencias.
export function alternativas(outfit, lugar, { closet, usos, hoy, ocasion, clima, todas, refs = [] }) {
  const base = outfit.piezas.arriba, { capa } = outfit.piezas;
  return (todas ? activas(closet) : sugeribles(closet, hoy))
    .filter(p => lugar === 'capa' ? base && puedeSerCapa(p, base) : TIPOS[p.tipo].lugar === lugar && (lugar !== 'arriba' || !capa || puedeSerCapa(capa, p)))
    .filter(p => !piezasDe(outfit).some(x => x.id === p.id))
    .filter(p => (!ocasion || sirveOcasion(p, ocasion)) && (!clima || sirveClima(p, clima)))
    .map(p => ({ prenda: p, hasta: ocupadaHasta(p, usos, hoy), choca: choques({ ...outfit.piezas, [lugar]: p }, refs).sinRef, v: puntajeColor({ ...outfit.piezas, [lugar]: p }) + gusto([p], ocasion) }))
    .sort((a, b) => !!a.hasta - !!b.hasta || b.v - a.v);
}
export const cambiar = (outfit, lugar, prenda, ctx) => terminar({ ...outfit.piezas, [lugar]: prenda }, ctx);

// Lo más parecido a una referencia con todo el clóset, esté disponible hoy o no; lo ocupado sale en avisos.
export function replicar(ref, { closet, usos, hoy, ocasion = 'casual' }) {
  const pide = repartir(ref.piezas), piezas = {}, notas = [];
  const usadas = new Set();
  for (const l of ['arriba', 'capa', 'abajo', 'pies'].filter(l => pide[l])) {
    const pieza = pide[l];
    const debajo = l === 'arriba' && pide.capa ? p => TIPOS[p.tipo].nivel < TIPOS[pide.capa.tipo].nivel : () => true; // si no, no cabría la capa encima
    const lista = activas(closet).filter(p => !usadas.has(p.id) && debajo(p))
      .filter(p => l === 'capa' ? (piezas.arriba ? puedeSerCapa(p, piezas.arriba) : TIPOS[p.tipo].nivel > 0) : l === 'arriba' ? TIPOS[p.tipo].lugar === 'arriba' || p.tipo === pieza.tipo : TIPOS[p.tipo].lugar === l)
      .map(p => ({ p, v: parecido(pieza, p), hasta: ocupadaHasta(p, usos, hoy) })).sort((a, b) => b.v - a.v);
    if (!lista.length) { notas.push({ lugar: l, clase: 'falta', pieza }); continue; }
    const e = lista.find(x => !x.hasta && lista[0].v - x.v <= .05) ?? lista[0]; // entre casi iguales, la que ya se puede usar
    piezas[l] = e.p; usadas.add(e.p.id);
    if (e.p.tipo !== pieza.tipo || distancia(color(e.p), color(pieza)) > 25) notas.push({ lugar: l, clase: 'reemplazo', pieza, prenda: e.p });
  }
  // Si el pin no muestra los zapatos, por ejemplo, se completa por color.
  for (const l of ['arriba', 'abajo', 'pies'].filter(l => !pide[l])) {
    const lista = disponibles(sugeribles(closet, hoy).filter(p => TIPOS[p.tipo].lugar === l && sirveOcasion(p, ocasion) && (l !== 'arriba' || !piezas.capa || puedeSerCapa(piezas.capa, p))), usos, hoy);
    if (lista.length) piezas[l] = lista.reduce((m, p) => puntajeColor({ ...piezas, [l]: p }) > puntajeColor({ ...piezas, [l]: m }) ? p : m);
    else notas.push({ lugar: l, clase: 'falta' });
  }
  return { ...terminar(piezas, { usos, hoy, refs: [ref], ocasion }), notas };
}

// Día en que todas las prendas de la referencia estarán disponibles, o null si ya lo están.
export const completaEl = o => o.avisos.map(a => a.hasta).sort().at(-1) ?? null;

export function busquedaPinterest(prenda, closet) {
  const otro = TIPOS[prenda.tipo].lugar === 'abajo' ? 'arriba' : 'abajo';
  const par = activas(closet).filter(p => TIPOS[p.tipo].lugar === otro).sort((a, b) => armonia(prenda, b) - armonia(prenda, a))[0];
  const texto = ['outfit hombre', describir(prenda), par && describir(par)].filter(Boolean).join(' ');
  return 'https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(texto);
}
