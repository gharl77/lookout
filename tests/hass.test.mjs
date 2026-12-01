// Home Assistant : lecture des états, recherche d'entités et commandes, contre un faux serveur local.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchHass, searchHass, callHass, cameraImage, sample } from '../lib/hass.js';

const STATES = [
  { entity_id: 'sensor.temperature_salon', state: '21.46', attributes: { friendly_name: 'Température du salon', unit_of_measurement: '°C', device_class: 'temperature' }, last_changed: '2026-11-23T12:00:00Z' },
  { entity_id: 'light.cuisine', state: 'off', attributes: { friendly_name: 'Cuisine' } },
  { entity_id: 'binary_sensor.porte_entree', state: 'on', attributes: { friendly_name: "Porte d'entrée", device_class: 'door' } },
  { entity_id: 'lock.porte', state: 'locked', attributes: { friendly_name: 'Serrure' } },
];
// Capteurs dont l'historique tarde plus ou moins (pas dans la liste de toutes les entités).
const SLOW = { 'sensor.exterieur': 150, 'sensor.grenier': 4000 };
const calls = [];
let refused = 0;
const server = http.createServer((req, res) => {
  const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.headers.authorization !== 'Bearer bon-jeton') { refused++; return json(401, { message: 'Unauthorized' }); }
  if (req.method === 'GET' && req.url === '/api/states') return json(200, STATES);
  const one = /^\/api\/states\/(.+)$/.exec(req.url);
  if (req.method === 'GET' && one) { const found = STATES.find((s) => s.entity_id === one[1]) ?? (SLOW[one[1]] && { entity_id: one[1], state: '3', attributes: { unit_of_measurement: '°C' } }); return found ? json(200, found) : json(404, { message: 'Entity not found.' }); }
  if (req.url.startsWith('/api/history/period/')) {
    const from = Date.now() - 24 * 3600e3, id = new URL(req.url, 'http://x').searchParams.get('filter_entity_id');
    const list = Array.from({ length: 50 }, (_, i) => ({ ...(i ? {} : { entity_id: id }), state: String(20 + i / 10), last_changed: new Date(from + i * 1700e3).toISOString() }));
    return void setTimeout(() => json(200, [list]), SLOW[id] ?? 0).unref();
  }
  if (req.url === '/api/camera_proxy/camera.entree') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end('image'); }
  if (req.url === '/api/camera_proxy/camera.page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<p>'); }
  if (req.method === 'POST' && req.url.startsWith('/api/services/')) {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => { calls.push({ url: req.url, body: JSON.parse(body) }); const s = STATES.find((x) => x.entity_id === JSON.parse(body).entity_id); if (s) s.state = s.state === 'on' ? 'off' : 'on'; json(200, []); });
    return undefined;
  }
  return json(404, {});
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());
const options = (entities, token = 'bon-jeton') => ({ url, token, entities: entities.map((entity, i) => ({ id: `e${i}`, entity, name: '', enabled: true })) });

test('les états des entités choisies sont lus, dans l’ordre, sans rien d’autre', async () => {
  const { entities, sourceErrors } = await fetchHass(options(['light.cuisine', 'sensor.temperature_salon']));
  assert.deepEqual(entities.map((e) => e.entity), ['light.cuisine', 'sensor.temperature_salon']);
  assert.equal(entities[0].action, 'toggle');
  assert.equal(entities[1].action, null);
  assert.equal(entities[1].unit, '°C');
  assert.deepEqual(sourceErrors, {});
});

test('une entité inconnue est signalée sans cacher les autres', async () => {
  const { entities, sourceErrors } = await fetchHass(options(['light.cuisine', 'sensor.absent']));
  assert.equal(entities.length, 1);
  assert.match(sourceErrors.e1, /sensor\.absent/);
});

test('un jeton refusé donne un message clair', async () => {
  for (let i = 0; i < 3; i++) await assert.rejects(fetchHass(options(['light.cuisine', 'sensor.temperature_salon', 'lock.porte'], 'mauvais')), /refusé/);
  assert.equal(refused, 1, 'un jeton refusé n’est pas présenté sans cesse');
  await assert.rejects(fetchHass(options(['light.cuisine'], 'mauvais'), { fresh: true }), /refusé/);
  assert.equal(refused, 2);
  await assert.rejects(fetchHass({ url, token: '', entities: [] }), /manquant/);
  await assert.rejects(fetchHass(options([])), /au moins une entité/);
});

test('la recherche filtre par nom ou identifiant', async () => {
  assert.deepEqual((await searchHass({ url, token: 'bon-jeton' }, 'porte')).map((e) => e.entity), ['binary_sensor.porte_entree', 'lock.porte']);
  assert.equal((await searchHass({ url, token: 'bon-jeton' }, '')).length, STATES.length);
});

test('une lumière se bascule ; une serrure ne peut pas être actionnée', async () => {
  await callHass({ url, token: 'bon-jeton' }, 'light.cuisine');
  assert.deepEqual(calls.at(-1), { url: '/api/services/light/toggle', body: { entity_id: 'light.cuisine' } });
  const before = calls.length;
  await assert.rejects(callHass({ url, token: 'bon-jeton' }, 'lock.porte'), /ne peut pas être actionnée/);
  await assert.rejects(callHass({ url, token: 'bon-jeton' }, 'light.cuisine/../../config'), /ne peut pas être actionnée/);
  assert.equal(calls.length, before);
});

test('les commandes d’une entité sont celles de son domaine, avec une valeur raisonnable', async () => {
  const call = (entity, command, value) => callHass({ url, token: 'bon-jeton' }, entity, command, value);
  for (const [entity, command, value, sent] of [['light.cuisine', 'level', 140, ['light/turn_on', { brightness_pct: 100 }]], ['light.cuisine', 'level', 0, ['light/turn_on', { brightness_pct: 1 }]], ['climate.t', 'target', '21.5', ['climate/set_temperature', { temperature: 21.5 }]],
    ['climate.t', 'mode', 'heat', ['climate/set_hvac_mode', { hvac_mode: 'heat' }]], ['cover.s', 'stop', null, ['cover/stop_cover', {}]], ['vacuum.r', 'dock', null, ['vacuum/return_to_base', {}]], ['media_player.t', 'level', 35, ['media_player/volume_set', { volume_level: 0.35 }]],
    ['input_number.x', 'value', 12.5, ['input_number/set_value', { value: 12.5 }]], ['select.x', 'option', 'Nuit', ['select/select_option', { option: 'Nuit' }]]]) {
    await call(entity, command, value);
    assert.deepEqual(calls.at(-1), { url: `/api/services/${sent[0]}`, body: { entity_id: entity, ...sent[1] } });
  }
  const before = calls.length;
  for (const [entity, command, value] of [['lock.porte', 'unlock', null], ['light.cuisine', 'constructor', 1], ['light.cuisine', 'toString', 1], ['climate.t', 'level', 5], ['alarm_control_panel.x', 'disarm', null]]) await assert.rejects(call(entity, command, value), /ne peut pas être actionnée/);
  for (const [entity, command, value] of [['light.cuisine', 'level', 'abc'], ['climate.t', 'target', null], ['select.x', 'option', '']]) await assert.rejects(call(entity, command, value), /Valeur invalide/);
  assert.equal(calls.length, before);
});

test('courbe : une valeur par demi-heure, la dernière connue vaut jusqu’à la suivante ; rien pour une ligne plate', async () => {
  const day = 24 * 3600e3, at = (h, state) => ({ state, last_changed: new Date(h * 3600e3).toISOString() });
  const curve = sample([at(1, '10'), at(2, 'unavailable'), at(12, '20')], 0, day);
  assert.equal(curve.length, 48);
  assert.deepEqual([curve[0], curve[20], curve[23], curve[47]], [10, 10, 20, 20]);
  assert.equal(sample([at(1, '10'), at(5, '10')], 0, day), null);
  assert.equal(sample([at(1, '10')], 0, day), null);
  // Demandée en arrière-plan : elle vient à la lecture suivante.
  const read = async () => (await fetchHass(options(['sensor.temperature_salon', 'light.cuisine']))).entities;
  for (let i = 0; i < 40 && !(await read())[0].curve; i++) await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal((await read())[0].curve.length, 48);
  assert.equal((await fetchHass({ ...options(['sensor.temperature_salon']), showHistory: false })).entities[0].curve, undefined);
});

test('courbe : la première fois, les états l’attendent un peu, pas davantage', async () => {
  assert.equal((await fetchHass(options(['sensor.exterieur']))).entities[0].curve.length, 48);
  const at = Date.now(), [late] = (await fetchHass(options(['sensor.grenier']))).entities;
  assert.equal(late.curve, undefined);
  assert.ok(Date.now() - at < 3000, 'un historique lent ne retient pas les états');
});

test('image d’une caméra : seulement une image, seulement une caméra', async () => {
  const access = { url: url.replace('http://', ''), token: 'bon-jeton' };
  assert.deepEqual([(await cameraImage(access, 'camera.entree')).type, String((await cameraImage(access, 'camera.entree')).bytes)], ['image/jpeg', 'image']);
  await assert.rejects(cameraImage(access, 'camera.page'), /ne renvoie pas une image/);
  await assert.rejects(cameraImage(access, 'camera.x/../../states'), /Entité invalide/);
  await assert.rejects(cameraImage(access, 'sensor.temperature_salon'), /Entité invalide/);
});

test('un Home Assistant muet n’est attendu qu’une fois, pas une fois par entité', async (t) => {
  let asked = 0;
  const mute = http.createServer((req) => { asked++; req.socket.destroy(); }).listen(0, '127.0.0.1');
  await new Promise((resolve) => mute.once('listening', resolve));
  t.after(() => mute.close());
  const entities = Array.from({ length: 6 }, (_, i) => ({ id: `e${i}`, entity: `sensor.s${i}`, enabled: true }));
  await assert.rejects(fetchHass({ url: `http://127.0.0.1:${mute.address().port}`, token: 'essai', entities }), /Home Assistant/);
  assert.equal(asked, 2, 'une entité, et un second essai');
});

test('listes de tâches : leurs éléments, ce qu’elles permettent, et les commandes', async (t) => {
  const lists = { 'todo.epicerie': [{ uid: 'a', summary: 'Lait', status: 'needs_action', due: '2026-12-24' }, { uid: 'b', summary: 'Pain', status: 'completed' }, { summary: 'Sans numéro', status: 'needs_action' }], 'todo.lecture': [] }, sent = [];
  const ha = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.setHeader('Content-Type', 'application/json');
    const id = req.url.split('/').pop();
    if (req.method === 'GET') return res.end(JSON.stringify({ entity_id: id, state: '2', attributes: { friendly_name: id, supported_features: id === 'todo.epicerie' ? 7 : 0 } }));
    if (req.url === '/api/services/todo/get_items?return_response') return res.end(JSON.stringify({ changed_states: [], service_response: Object.fromEntries(Object.entries(lists).map(([x, items]) => [x, { items }])) }));
    sent.push([req.url.replace('/api/services/', ''), JSON.parse(body)]);
    res.end('[]');
  });
  await new Promise((resolve) => ha.listen(0, '127.0.0.1', resolve));
  t.after(() => { ha.closeAllConnections(); ha.close(); });
  const options = { url: `http://127.0.0.1:${ha.address().port}`, token: 'x', showHistory: false, entities: [{ id: '1', entity: 'todo.epicerie' }, { id: '2', entity: 'todo.lecture' }] };
  const [list, other] = (await fetchHass(options)).entities;
  assert.deepEqual(list.items.map((x) => [x.uid, x.text, x.done, x.due]), [['a', 'Lait', false, '2026-12-24'], ['Sans numéro', 'Sans numéro', false, null], ['b', 'Pain', true, null]], 'à faire d’abord');
  assert.deepEqual([list.adds, list.removes, list.edits, other.adds, other.items], [true, true, true, false, []]);
  await callHass(options, 'todo.epicerie', 'add', '  Œufs ');
  await callHass(options, 'todo.epicerie', 'check', { uid: 'a', done: true });
  await callHass(options, 'todo.epicerie', 'remove', { uid: 'b' });
  await callHass(options, 'todo.epicerie', 'clear');
  assert.deepEqual(sent, [['todo/add_item', { entity_id: 'todo.epicerie', item: 'Œufs' }], ['todo/update_item', { entity_id: 'todo.epicerie', item: 'a', status: 'completed' }], ['todo/remove_item', { entity_id: 'todo.epicerie', item: 'b' }], ['todo/remove_completed_items', { entity_id: 'todo.epicerie' }]]);
  await assert.rejects(callHass(options, 'todo.epicerie', 'add', '   '), /Valeur invalide/);
  await assert.rejects(callHass(options, 'todo.epicerie'), /ne peut pas être actionnée/);
});
