// Correr con: node --test app/reglas.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { TIPOS, alternativas, armar, armonia, cambiar, claveDe, complementos, completaEl, contraste, descansaHasta, describir, explicar, fechaLocal, limpia as marcarLimpia, nombreColor, outfitsDe, paleta, puestas, registroDe, replicar, sumarDias, usosSinLavar } from './reglas.js';

const P = (id, tipo, hex, extra = {}) => ({ id, tipo, colores: [hex], corte: 'normal', estampado: false, ocasion: 'casual', clima: 'cualquiera', ...extra });
const usosDe = (id, ...fechas) => fechas.map(fecha => ({ fecha, prendas: [id] }));
const hoy = '2026-12-25';
const base = { usos: [], hoy, ocasion: 'casual', clima: 'templado' };

const closet = [
  P('blanca', 'camiseta', '#f7f7f5'), P('negra', 'camiseta', '#161616'), P('barca', 'deportiva', '#24408e', { estampado: true }),
  P('rayas', 'camisa', '#9cc3e4', { estampado: true }), P('hverde', 'hoodie', '#4a7550', { corte: 'ancho', clima: 'frio' }),
  P('jclaro', 'jean', '#8fb0d0', { corte: 'ancho' }), P('jgris', 'jean', '#4a4a4a', { corte: 'ancho' }), P('cnegro', 'cargo', '#202020', { corte: 'ancho' }),
  P('tblancos', 'tenis', '#f0f0ee', { corte: undefined }), P('tnegros', 'tenis', '#161616', { corte: undefined }),
];
const ids = o => Object.fromEntries(Object.entries(o.piezas).map(([l, p]) => [l, p?.id]));

test('camiseta usada un lunes vuelve el lunes siguiente', () => {
  const p = closet[0], u = usosDe('blanca', '2026-12-21');
  assert.equal(descansaHasta(p, u, '2026-12-21'), '2026-12-28');
  assert.equal(descansaHasta(p, u, '2026-12-27'), '2026-12-28');
  assert.equal(descansaHasta(p, u, '2026-12-28'), null);
});

test('pantalón: 3 usos, aunque sean salteados, y luego 7 días', () => {
  const p = closet[5];
  assert.equal(descansaHasta(p, usosDe('jclaro', '2026-12-21', '2026-12-23'), hoy), null);
  assert.equal(descansaHasta(p, usosDe('jclaro', '2026-12-21', '2026-12-23', '2026-12-24'), hoy), '2026-12-31');
  assert.equal(descansaHasta(p, usosDe('jclaro', '2026-12-21', '2026-12-22', '2026-12-23'), '2026-12-30'), null);
  assert.equal(descansaHasta(p, usosDe('jclaro', '2026-12-10', '2026-12-11', '2026-12-24'), hoy), null, '7 días sin usarse reinician la cuenta');
});

test('cada prenda puede tener su propio límite de repeticiones', () => {
  const dos = { ...closet[0], usosMax: 2 };
  assert.equal(descansaHasta(dos, usosDe('blanca', '2026-12-24'), hoy), null);
  assert.equal(descansaHasta(dos, usosDe('blanca', '2026-12-22', '2026-12-24'), hoy), '2026-12-31');
  assert.equal(descansaHasta({ ...closet[0], usosMax: 0 }, usosDe('blanca', '2026-12-23', '2026-12-24', hoy), hoy), null, '0 es sin límite');
  assert.equal(descansaHasta({ ...closet[4], usosMax: 1 }, usosDe('hverde', hoy), hoy), '2027-01-01', 'también limita lo que no tenía límite');
  assert.equal(descansaHasta({ ...closet[5], usosMax: 1 }, usosDe('jclaro', '2026-12-24'), hoy), '2026-12-31');
  assert.equal(puestas(dos, usosDe('blanca', '2026-12-10', '2026-12-24'), hoy), 1);
});

test('zapatos y hoodies sin límite', () => {
  const f = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', hoy];
  assert.equal(descansaHasta(closet[4], usosDe('hverde', ...f), hoy), null);
  assert.equal(descansaHasta(closet[8], usosDe('tblancos', ...f), hoy), null);
});

test('fechas locales y cambio de año', () => {
  assert.equal(fechaLocal(new Date(2026, 11, 25, 23, 59)), '2026-12-25');
  assert.equal(sumarDias('2026-12-28', 7), '2027-01-04');
});

test('da 3 outfits completos y distintos, y "otros 3" no repite', () => {
  const uno = armar({ ...base, closet });
  assert.equal(uno.outfits.length, 3);
  for (const o of uno.outfits) assert.ok(o.piezas.arriba && o.piezas.abajo && o.piezas.pies);
  assert.equal(new Set(uno.outfits.map(o => o.piezas.arriba.id)).size, 3);
  const vistos = new Set(uno.outfits.map(claveDe));
  for (const o of armar({ ...base, closet, vistos }).outfits) assert.ok(!vistos.has(claveDe(o)));
});

test('no sugiere prendas en descanso si hay libres; si no hay, la más antigua y avisa', () => {
  const dos = [closet[0], closet[1], closet[5], closet[8]];
  let r = armar({ ...base, closet: dos, usos: usosDe('negra', '2026-12-24') });
  assert.ok(r.outfits.every(o => o.piezas.arriba.id === 'blanca' && !o.avisos.length));
  r = armar({ ...base, closet: dos, usos: [...usosDe('negra', '2026-12-24'), ...usosDe('blanca', '2026-12-20')] });
  assert.equal(r.outfits[0].piezas.arriba.id, 'blanca');
  assert.deepEqual(r.outfits[0].avisos, [{ id: 'blanca', hasta: '2026-12-27' }]);
});

test('lo no disponible no se sugiere ese día, ni siendo lo único, y vuelve al siguiente', () => {
  const sin = (...x) => closet.map(p => x.includes(p.id) ? { ...p, noDisponible: hoy } : p);
  const usadas = r => r.outfits.flatMap(o => Object.values(ids(o)));
  assert.ok(usadas(armar({ ...base, closet, n: 99 })).includes('jclaro'));
  assert.ok(!usadas(armar({ ...base, closet: sin('jclaro'), n: 99 })).includes('jclaro'));
  assert.ok(usadas(armar({ ...base, hoy: sumarDias(hoy, 1), closet: sin('jclaro'), n: 99 })).includes('jclaro'));
  assert.deepEqual(armar({ ...base, closet: sin('jclaro', 'jgris', 'cnegro') }).falta, ['abajo']);
  // las demás descansan: sale la más antigua de ellas, no la marcada
  const usos = [{ fecha: '2026-12-24', prendas: ['blanca', 'barca', 'rayas'] }];
  assert.ok(!usadas(armar({ ...base, clima: 'calor', usos, closet: sin('negra'), n: 99 })).includes('negra'));
  const o = armar({ ...base, closet, n: 1 }).outfits[0];
  assert.ok(!alternativas(o, 'pies', { ...base, closet: sin('tblancos', 'tnegros') }).length);
  assert.equal(replicar({ piezas: [closet[0]] }, { ...base, closet: sin('tblancos', 'tnegros') }).piezas.pies, undefined);
});

test('respeta ocasión y clima, y dice qué falta', () => {
  const r = armar({ ...base, closet, ocasion: 'formal' });
  assert.deepEqual(r, { outfits: [], falta: ['arriba', 'abajo', 'pies'] });
  const calor = armar({ ...base, closet, clima: 'calor', n: 50 });
  assert.ok(calor.outfits.every(o => o.piezas.arriba.id !== 'hverde'));
  const parcial = armar({ ...base, closet: [closet[0], closet[5]] });
  assert.deepEqual(parcial.falta, ['pies']);
  assert.equal(parcial.outfits.length, 1);
});

test('con frío agrega capa sobre la camiseta', () => {
  const r = armar({ ...base, closet: [closet[0], closet[4], closet[5], closet[8]], clima: 'frio', n: 5 });
  assert.ok(r.outfits.some(o => o.piezas.capa?.id === 'hverde' && o.piezas.arriba.id === 'blanca'));
  assert.ok(r.outfits.every(o => o.piezas.capa !== o.piezas.arriba));
});

test('camisa abierta sobre camiseta: solo casual y templado', () => {
  const abierta = o => o.piezas.capa?.tipo === 'camisa' && o.piezas.arriba.tipo === 'camiseta';
  const todos = armar({ ...base, closet, n: 200 }).outfits;
  assert.ok(todos.some(abierta));
  assert.ok(todos.some(o => o.piezas.arriba.id === 'rayas' && !o.piezas.capa), 'la camisa cerrada sigue saliendo');
  assert.equal(new Set(todos.map(claveDe)).size, todos.length);
  for (const fija of [closet[0], closet[3]]) {
    const r = armar({ ...base, closet, fija, n: 50 }).outfits;
    assert.ok(r.some(abierta) && r.every(o => Object.values(o.piezas).includes(fija)));
  }
  assert.ok(!armar({ ...base, closet, clima: 'calor', n: 200 }).outfits.some(abierta));
  assert.ok(!armar({ ...base, closet, usos: usosDe('rayas', '2026-12-24'), n: 200 }).outfits.some(abierta), 'no usa una camisa en lavado');
});

test('combinar con esta: siempre la incluye y avisa si descansa', () => {
  const r = armar({ ...base, closet, fija: closet[1], usos: usosDe('negra', '2026-12-24') });
  assert.equal(r.outfits.length, 3);
  assert.ok(r.outfits.every(o => o.piezas.arriba.id === 'negra' && o.avisos[0].id === 'negra'));
});

test('varios outfits el mismo día: separados, y una sola puesta por día', () => {
  const dia = registroDe(hoy, [{ ocasion: 'casual', prendas: ['blanca', 'jgris'] }, { prendas: [] }, { ocasion: 'deporte', prendas: ['barca', 'jgris'] }]);
  assert.deepEqual(dia.prendas, ['blanca', 'jgris', 'barca']);
  assert.deepEqual(outfitsDe(dia, closet).map(o => o.ocasion), ['casual', 'deporte'], 'el que queda vacío se borra');
  assert.equal(puestas(closet.find(p => p.id === 'jgris'), [dia], hoy), 1);
  assert.deepEqual(outfitsDe({ fecha: hoy, prendas: ['blanca'] }, closet), [{ prendas: ['blanca'] }], 'día anotado antes');
  assert.deepEqual(outfitsDe(undefined, closet), []);
  const con = ocasion => complementos({ abajo: P('', 'jean', '#4a4a4a') }, ocasion).some(c => c.que === 'Correa');
  assert.ok(con('casual') && !con('deporte'));
});

test('día viejo con dos outfits juntos: se separa solo si ambos salen completos', () => {
  const de = (...prendas) => outfitsDe({ fecha: hoy, prendas }, closet).map(o => o.prendas);
  assert.deepEqual(de('negra', 'jclaro', 'tnegros', 'rayas', 'blanca', 'jgris', 'tblancos'), [['negra', 'jclaro', 'tnegros'], ['rayas', 'blanca', 'jgris', 'tblancos']]);
  for (const junto of [['rayas', 'blanca', 'jgris', 'tblancos'], ['negra', 'jclaro', 'tnegros', 'hverde'], ['negra', 'jclaro', 'tnegros', 'blanca', 'jgris'], ['negra', 'borrada', 'tnegros']]) assert.deepEqual(de(...junto), [junto]);
});

test('creador: se arma pieza por pieza desde cualquier lugar', () => {
  const rojo = P('rojo', 'tela', '#c4202b'), verde = P('verde', 'camiseta', '#347c47');
  const ctx = { ...base, closet: [...closet, rojo, verde].map(p => p.id === 'negra' ? { ...p, lavando: hoy } : p), todas: true };
  let o = { piezas: {} };
  assert.equal(alternativas(o, 'pies', ctx).length, 2);
  o = cambiar(o, 'abajo', rojo, ctx);
  const arriba = alternativas(o, 'arriba', ctx);
  assert.ok(arriba.find(a => a.prenda.id === 'verde').choca && !arriba.find(a => a.prenda.id === 'blanca').choca);
  assert.equal(arriba.at(-1).prenda.id, 'negra', 'en lavado: de última y con fecha');
  assert.ok(arriba.at(-1).hasta);
  o = cambiar(cambiar(o, 'arriba', closet[0], ctx), 'capa', closet[3], ctx);
  assert.ok(!alternativas(o, 'arriba', ctx).some(a => ['hoodie', 'camisa'].includes(a.prenda.tipo)), 'nada que no quepa debajo de la capa');
});

test('cambiar una pieza deja las demás igual', () => {
  const o = armar({ ...base, closet }).outfits[0];
  const alt = alternativas(o, 'pies', { ...base, closet });
  const n = cambiar(o, 'pies', alt[0].prenda, base);
  assert.notEqual(n.piezas.pies.id, o.piezas.pies.id);
  assert.equal(n.piezas.arriba, o.piezas.arriba);
  assert.equal(n.piezas.abajo, o.piezas.abajo);
});

const pinBarca = { piezas: [P('', 'deportiva', '#1f3f8f', { estampado: true }), P('', 'cargo', '#262626', { corte: 'ancho' }), P('', 'tenis', '#141414', { corte: undefined })] };
const pinHoodie = { piezas: [P('', 'hoodie', '#47704c', { corte: 'ancho' }), P('', 'jean', '#8fafcf', { corte: 'ancho' }), P('', 'tenis', '#ece2c8', { corte: undefined })], accesorios: ['Anillo'] };
const pinCapas = { piezas: [P('', 'camisa', '#8fb0e0', { estampado: true }), P('', 'camiseta', '#ffffff'), P('', 'jean', '#454545', { corte: 'ancho' })], accesorios: ['Reloj', 'Cadena'] };

test('replica tus tres pines', () => {
  assert.deepEqual(ids(replicar(pinBarca, { ...base, closet })), { arriba: 'barca', abajo: 'cnegro', pies: 'tnegros' });
  const h = replicar(pinHoodie, { ...base, closet });
  assert.deepEqual(ids(h), { arriba: 'hverde', abajo: 'jclaro', pies: 'tblancos' });
  assert.match(h.accesorio, /anillo/);
  const c = ids(replicar(pinCapas, { ...base, closet }));
  assert.equal(c.arriba, 'blanca'); assert.equal(c.capa, 'rayas'); assert.equal(c.abajo, 'jgris'); assert.ok(c.pies);
});

test('jean claro del pin: gana el azul normal sobre el gris oscuro ancho', () => {
  const pin = { piezas: [P('', 'jean', '#93a9b4', { corte: 'ancho' })] };
  assert.equal(replicar(pin, { ...base, closet: [P('azul', 'jean', '#6681a3'), P('gris', 'jean', '#4a4a4a', { corte: 'ancho' })] }).piezas.abajo.id, 'azul');
  assert.equal(nombreColor('#93a9b4'), 'azul claro');
  assert.equal(nombreColor('#47614a'), 'verde oscuro');
});

test('patrón, segundo color y capa', () => {
  const raya = (id, a, b, x) => P(id, 'camisa', a, { colores: [a, b], estampado: true, patron: 'rayas', ...x });
  const c = [closet[0], closet[1], raya('azulblanca', '#8fb0e0', '#ffffff'), raya('rojablanca', '#c4202b', '#ffffff'), P('lisa', 'camisa', '#8fb0e0'), P('cuadros', 'camisa', '#8fb0e0', { colores: ['#8fb0e0', '#ffffff'], estampado: true, patron: 'cuadros' }), closet[6], closet[8]];
  const pin = x => ({ piezas: [raya('', '#8fb0e0', '#ffffff', x), P('', 'camiseta', '#ffffff'), P('', 'jean', '#454545')] });
  assert.deepEqual(ids(replicar(pin({ capa: true }), { ...base, closet: c })), { arriba: 'blanca', capa: 'azulblanca', abajo: 'jgris', pies: 'tblancos' });
  // principal y secundario marcados al revés: sigue siendo la misma camisa
  const alReves = { piezas: [raya('', '#ffffff', '#8fb0e0', { capa: true }), P('', 'camiseta', '#ffffff')] };
  assert.equal(replicar(alReves, { ...base, closet: c }).piezas.capa.id, 'azulblanca');
  // solo se ve la capa: completa la de abajo y no la usa como camiseta
  const sola = replicar({ piezas: [raya('', '#8fb0e0', '#ffffff', { capa: true })] }, { ...base, closet: c });
  assert.equal(sola.piezas.capa.id, 'azulblanca');
  assert.equal(sola.piezas.arriba.tipo, 'camiseta');
  // la misma camisa cerrada va de prenda principal
  assert.equal(replicar({ piezas: [raya('', '#8fb0e0', '#ffffff')] }, { ...base, closet: c }).piezas.arriba.id, 'azulblanca');
  assert.equal(describir(c[2]), 'camisa de rayas celeste y blanca');
  assert.equal(describir(closet[3]), 'camisa celeste', 'las prendas de antes siguen igual');
});

test('replicar dice qué falta y qué reemplazó', () => {
  const r = replicar(pinHoodie, { ...base, closet: [closet[1], closet[5]] });
  assert.ok(r.notas.some(n => n.lugar === 'arriba' && n.clase === 'reemplazo'));
  assert.ok(r.notas.some(n => n.lugar === 'pies' && n.clase === 'falta'));
});

test('replicar usa también lo que no está disponible y dice cuándo se completa', () => {
  const con = (cambios, usos = []) => replicar(pinBarca, { ...base, usos, closet: closet.map(p => ({ ...p, ...cambios[p.id] })) });
  assert.equal(completaEl(con({})), null);
  const uso = con({}, usosDe('barca', '2026-12-24'));
  assert.equal(uso.piezas.arriba.id, 'barca');
  assert.equal(completaEl(uso), '2026-12-31');
  const varias = con({ barca: { noDisponible: hoy }, cnegro: { lavando: '2026-12-22' } });
  assert.deepEqual(ids(varias), ids(con({})));
  assert.deepEqual(varias.avisos, [{ id: 'barca', hasta: '2026-12-26' }, { id: 'cnegro', hasta: '2026-12-29' }]);
  assert.equal(completaEl(varias), '2026-12-29', 'manda la última en volver');
  // entre dos iguales, la que ya se puede usar
  const gemela = replicar(pinBarca, { ...base, closet: [...closet, { ...closet[2], id: 'barca2' }], usos: usosDe('barca', '2026-12-24') });
  assert.equal(gemela.piezas.arriba.id, 'barca2');
  const alt = x => alternativas(uso, 'pies', { ...base, closet: closet.map(p => p.id === 'tblancos' ? { ...p, lavando: hoy } : p), ...x }).map(a => a.prenda.id);
  assert.deepEqual([alt({}), alt({ todas: true })], [[], ['tblancos']]);
});

test('las referencias guardadas empujan las sugerencias diarias', () => {
  const con = armar({ ...base, closet, refs: [pinHoodie], n: 1 }).outfits[0];
  assert.deepEqual(ids(con), { arriba: 'hverde', abajo: 'jclaro', pies: 'tblancos' });
});

test('color: rojo con verde es peor que con neutros, y doble estampado resta', () => {
  const rojo = P('r', 'camiseta', '#c4202b'), verde = P('v', 'tela', '#347c47'), negro = P('n', 'tela', '#161616');
  assert.ok(armonia(rojo, verde) < armonia(rojo, negro));
  assert.ok(armonia({ ...rojo, estampado: true }, { ...negro, estampado: true }) < armonia(rojo, negro));
  assert.equal(nombreColor('#ffffff'), 'blanco');
  assert.equal(describir(P('', 'camiseta', '#ffffff')), 'camiseta blanca');
  assert.equal(describir(P('', 'formales', '#161616')), 'zapatos formales negros');
  assert.equal(describir(P('', 'camisa', '#4a4a4a')), 'camisa gris oscuro');
});

test('paleta separa colores por cantidad', () => {
  const px = [...Array(70)].flatMap(() => [200, 30, 40]).concat([...Array(30)].flatMap(() => [20, 40, 160]));
  const r = paleta(px, 3);
  assert.equal(r[0].hex, '#c81e28');
  assert.ok(Math.abs(r[0].peso - .7) < .01);
  assert.deepEqual(paleta([]), []);
});

test('camisetilla, correa y medias según el outfit', () => {
  const c = piezas => Object.fromEntries(complementos(piezas).map(x => [x.que, x.color]));
  const blanca = P('', 'camiseta', '#f7f7f5'), jean = P('', 'jean', '#6681a3'), blancos = P('', 'tenis', '#f7f7f5'), cafes = P('', 'formales', '#6d4a30');
  assert.deepEqual(c({ arriba: blanca, abajo: jean, pies: blancos }), { Camisetilla: 'gris claro', Correa: 'negra', Medias: 'blancas' });
  assert.deepEqual(c({ arriba: P('', 'camisa', '#161616'), abajo: P('', 'tela', '#1d2a4a'), pies: cafes }), { Camisetilla: 'negra', Correa: 'café', Medias: 'azul marino' });
  assert.deepEqual(c({ arriba: P('', 'deportiva', '#2456ad'), abajo: P('', 'short', '#161616'), pies: P('', 'sandalias', '#161616') }), { Camisetilla: 'blanca' });
  for (const [tipo, t] of Object.entries(TIPOS)) if (['arriba', 'capa'].includes(t.lugar)) assert.ok(c({ [t.lugar]: P('', tipo, '#2456ad') }).Camisetilla, tipo);
  assert.deepEqual(complementos({ arriba: blanca, abajo: jean, pies: blancos }).map(x => x.hex), ['#c4c4c4', '#161616', '#f7f7f5']);
  assert.deepEqual(complementos({}), []);
});

test('lavando: 7 días fuera, ni siendo lo único, y vuelve sola', () => {
  const lava = { ...closet[4], lavando: '2026-12-24' }; // un hoodie, que por uso nunca descansa
  assert.equal(descansaHasta(lava, [], hoy), '2026-12-31');
  assert.equal(descansaHasta(lava, [], '2026-12-31'), null);
  assert.equal(descansaHasta({ ...closet[0], lavando: '2026-12-21' }, usosDe('blanca', '2026-12-24'), hoy), '2026-12-31', 'manda la fecha más lejana');
  const c = [{ ...closet[0], lavando: hoy }, closet[5], closet[8]];
  assert.deepEqual(armar({ ...base, closet: c }).falta, ['arriba']);
  assert.deepEqual(armar({ ...base, closet: c, hoy: '2027-01-01' }).falta, []);
  assert.deepEqual(armar({ ...base, closet: c, fija: c[0] }).outfits[0].avisos, [{ id: 'blanca', hasta: '2027-01-01' }]);
});

test('colores: los clásicos ganan a los que chocan y cada outfit dice por qué', () => {
  const de = (tipo, c) => P(tipo + c, tipo, c);
  const celeste = de('camisa', '#9cc3e4'), beige = de('tela', '#cdb28c'), azul = de('camiseta', '#2456ad'), naranja = de('tela', '#e27a2c'), rojo = de('camiseta', '#c4202b'), verde = de('tela', '#347c47');
  assert.ok(armonia(celeste, beige) > .75);
  assert.ok(armonia(azul, naranja) > armonia(rojo, verde));
  const e = (arriba, abajo, pies) => explicar({ arriba, abajo, pies });
  assert.deepEqual(e(celeste, beige), { paleta: 'Neutros con un color', razones: ['camisa celeste con pantalón de tela beige: el beige hace de neutro y deja que resalte el celeste.'] });
  assert.equal(e(azul, naranja).paleta, 'Colores opuestos');
  assert.notEqual(e(azul, verde).paleta, 'Colores opuestos');
  assert.equal(e(closet[0], closet[7], closet[9]).paleta, 'Solo neutros');
  const mal = e(rojo, closet[7], de('tenis', '#347c47'));
  assert.equal(mal.paleta, 'Mezcla arriesgada');
  assert.ok(mal.razones.some(r => /camiseta roja con tenis verde.*compiten/.test(r)), 'avisa aunque no se toquen');
  assert.match(e({ ...rojo, estampado: true }, { ...verde, estampado: true }).razones[0], /dos estampados/);
  assert.match(explicar({ capa: closet[4], arriba: closet[0], abajo: closet[7], pies: de('tenis', '#347c47') }).razones.join(), /hoodie verde con tenis verde: son casi/);
  assert.equal(explicar({ arriba: rojo }), null);
  assert.ok(armar({ ...base, closet }).outfits.every(o => o.colores.razones.length >= 2));
});

test('prendas nuevas: nombre, lugar y nada de deporte con camisa', () => {
  assert.equal(describir(P('', 'sudadera', '#161616')), 'sudadera negra');
  assert.equal(describir(P('', 'pantaloneta', '#c4202b')), 'pantaloneta deportiva roja');
  assert.equal(describir(P('', 'buzo', '#161616')), 'hoodie sin capucha negro');
  const c = [P('camisa', 'camisa', '#f7f7f5'), P('gris', 'camiseta', '#868686'), P('sud', 'sudadera', '#161616'), closet[8]];
  assert.equal(armar({ ...base, closet: c, n: 1 }).outfits[0].piezas.arriba.id, 'gris');
  const frio = armar({ ...base, clima: 'frio', closet: [closet[0], P('buzo', 'buzo', '#868686'), c[2], closet[8]], n: 5 });
  assert.ok(frio.outfits.some(o => o.piezas.capa?.id === 'buzo'));
});

test('ya está limpia: queda libre y sin puestas; sin lavar vuelve a los 7 días', () => {
  const u = usosDe('blanca', '2026-12-23');
  const limpia = { ...closet[0], lavada: '2026-12-23' };
  assert.equal(descansaHasta(limpia, u, hoy), null);
  assert.equal(puestas(limpia, u, hoy), 0);
  assert.deepEqual(usosSinLavar(limpia, u, hoy), []);
  assert.equal(descansaHasta(limpia, [...u, ...usosDe('blanca', hoy)], hoy), '2027-01-01', 'usarla después vuelve a contar');
  for (const p of [closet[0], { ...closet[4], lavando: '2026-12-24' }]) assert.equal(descansaHasta(marcarLimpia(p, u, hoy), u, hoy), null, 'por uso o a mano, limpia es libre');
  assert.equal(descansaHasta(closet[0], u, '2026-12-30'), null);
  assert.deepEqual(usosSinLavar(closet[0], u, '2026-12-30'), ['2026-12-23'], 'libre, pero sigue sin lavar');
});

test('mezcla arriesgada: al final, salvo que venga de una referencia', () => {
  const c = [P('roja', 'camiseta', '#c4202b'), P('verde', 'tela', '#347c47'), closet[5], closet[8]];
  const con = refs => armar({ ...base, closet: c, refs, n: 5 }).outfits;
  assert.deepEqual(con([]).map(o => o.piezas.abajo.id), ['jclaro', 'verde']);
  assert.equal(con([]).at(-1).colores.paleta, 'Mezcla arriesgada');
  const ref = { piezas: [P('', 'camiseta', '#c02030'), P('', 'tela', '#357a48')] };
  assert.equal(con([ref])[0].piezas.abajo.id, 'verde');
  assert.equal(con([ref])[0].colores.paleta, 'Mezcla arriesgada, como en tu referencia');
  assert.equal(con([{ piezas: [P('', 'camiseta', '#c02030')] }])[0].piezas.abajo.id, 'jclaro', 'una referencia de una sola prenda no la respalda');
});

test('deporte: primero lo deportivo, lo normal completa y no se cuela en casual', () => {
  const pant = P('pant', 'pantaloneta', '#161616', { ocasion: 'deporte' }), jog = P('jog', 'jogger', '#868686');
  const c = [...closet, pant, jog, P('fz', 'formales', '#161616', { ocasion: 'formal' })];
  const r = armar({ ...base, closet: c, ocasion: 'deporte', n: 99 }).outfits;
  assert.deepEqual([r[0].piezas.arriba.id, r[0].piezas.abajo.id], ['barca', 'pant']);
  assert.ok(r.every(o => ['pant', 'jog'].includes(o.piezas.abajo.id) && o.piezas.arriba.id !== 'rayas' && o.piezas.pies.id !== 'fz'));
  assert.deepEqual(r[0].complementos.map(x => x.que), ['Camisetilla', 'Medias']);
  assert.ok(armar({ ...base, closet: c, n: 99 }).outfits.every(o => o.piezas.abajo.id !== 'pant'));
  assert.ok(armar({ ...base, closet: [closet[0], jog, closet[8]], ocasion: 'deporte' }).outfits.length, 'sin ropa deportiva también arma');
});

test('el contraste sube solo cuando prenda y fondo se parecen', () => {
  const tela = (v, ancho) => Array.from({ length: 100 }, (_, i) => [v, v, v].map(x => x + (i % 5 - 2) * ancho));
  assert.ok(contraste(tela(150, 4), tela(140, 4)).k > 3, 'gris sobre gris');
  assert.equal(contraste(tela(220, 4), tela(60, 4)).k, 1, 'blanco sobre oscuro');
  assert.ok(contraste(tela(130, 4), tela(128, 60)).k < 1.5, 'una sábana estampada se saturaría');
  assert.equal(contraste([], tela(60, 4)).k, 1, 'sin muestras no cambia nada');
});

test('armar da lo mismo con muchas prendas que puntuando cada combinación', () => {
  // Las mejores de un clóset grande siguen saliendo cuando el clóset se reduce justo a ellas.
  const cols = ['#161616', '#f7f7f5', '#2456ad', '#c4202b', '#347c47', '#cdb28c', '#868686', '#6d4a30', '#1d2a4a', '#9cc3e4'];
  const closet = ['camiseta', 'jean', 'tenis'].flatMap(tipo => cols.map((c, i) => ({ id: tipo + i, tipo, colores: [c], ocasion: 'casual', clima: 'cualquiera' })));
  const op = { closet, usos: [], hoy: '2027-01-02', ocasion: 'casual', clima: 'calor', n: 1 };
  const [mejor] = armar(op).outfits, suyas = Object.values(mejor.piezas);
  assert.equal(claveDe(armar({ ...op, closet: suyas }).outfits[0]), claveDe(mejor));
  const v = o => armonia(o.arriba, o.abajo) * .5 + armonia(o.arriba, o.pies) * .2 + armonia(o.abajo, o.pies) * .3;
  const de = t => closet.filter(p => p.tipo === t);
  const tope = Math.max(...de('camiseta').flatMap(arriba => de('jean').flatMap(abajo => de('tenis').map(pies => v({ arriba, abajo, pies })))));
  assert.ok(Math.abs(v(mejor.piezas) - tope) < 1e-9);
});
