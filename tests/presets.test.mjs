// Carte Mesures : un Prometheus qui suit plusieurs machines, les préréglages de chacune, MySpeed.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fetchMetrics, metricChoices, machinesOf, rowLabels, oneRowPerDisk, diskName } from '../lib/metrics.js';
import { NODE, NODE_ALL, WINDOWS, READY, scoped } from '../public/metric-presets.js';
import { metricSource, metricItem, normalize, defaultConfig, newSection } from '../public/shared.js';

/** Faux service : `answer(url, req)` donne la réponse (objet JSON) ou un état HTTP. */
async function serve(t, answer) {
  const asked = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    asked.push({ url, headers: req.headers });
    const out = answer(url, req);
    if (typeof out === 'number') { res.writeHead(out); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(out));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { base: `http://127.0.0.1:${server.address().port}`, asked };
}
const vector = (list) => ({ status: 'success', data: { resultType: 'vector', result: list.map(([metric, value]) => ({ metric, value: [1, String(value)] })) } });

test('une requête pour une machine, ou pour toutes', () => {
  assert.equal(scoped('node_load5{§}', 'instance="a:9100"'), 'node_load5{instance="a:9100"}');
  assert.equal(scoped('node_load5{§}'), 'node_load5');
  assert.equal(scoped('rate(x{mode="idle"§}[5m])', 'instance="a"'), 'rate(x{mode="idle",instance="a"}[5m])');
  assert.equal(scoped('rate(x{mode="idle"§}[5m])'), 'rate(x{mode="idle"}[5m])');
  for (const [name, values] of [...NODE, ...WINDOWS]) {
    for (const query of [scoped(values.query, 'instance="a"'), scoped(values.query)]) assert.ok(!query.includes('§') && !/\{\}|\{,/.test(query), `${name} : ${query}`);
  }
  // Les préréglages d'un Prometheus sans machine choisie n'ont plus de marque, ni de « needs ».
  for (const [, values] of READY.prometheus) if (values) assert.ok(!values.query.includes('§') && values.needs === undefined);
});

test('les machines d’un Prometheus : leur nom, ce qu’elles ne donnent pas, et une étiquette bien protégée', () => {
  const node = [['Maison', 'a:9100', 'maison'], ['node', 'b:9100', 'nas'], ['node', 'c:9100', ''], ['node', 'c:9100', '']].map(([job, instance, nodename]) => ({ metric: { job, instance, nodename } }));
  const found = machinesOf(node, [{ metric: { job: 'pc', instance: 'd:9182' } }], { temperature: [{ metric: { instance: 'a:9100' } }], disk: [{ metric: { instance: 'a:9100' } }, { metric: { instance: 'b:9100' } }] });
  assert.deepEqual(found.map((m) => [m.kind, m.name, m.missing.join('+')]), [['node', 'c', 'temperature+disk'], ['node', 'Maison', ''], ['node', 'nas', 'temperature'], ['windows', 'pc', '']]);
  assert.equal(found.find((m) => m.name === 'Maison').matcher, 'instance="a:9100"');
  assert.equal(machinesOf([{ metric: { job: 'x', instance: 'h"\\o' } }], [])[0].matcher, 'instance="h\\"\\\\o"');
});

test('une ligne par machine porte le nom qui les distingue : la tâche, sinon le nom de la machine, sinon son adresse', () => {
  const series = (list) => list.map((metric) => ({ metric }));
  assert.deepEqual(rowLabels(series([{ job: 'Maison', instance: 'a:9100', nodename: 'm' }, { job: 'NAS', instance: 'b:9100', nodename: 'n' }])), ['Maison', 'NAS']);
  assert.deepEqual(rowLabels(series([{ job: 'node', instance: 'a:9100', nodename: 'm' }, { job: 'node', instance: 'b:9100', nodename: 'n' }])), ['m', 'n']);
  assert.deepEqual(rowLabels(series([{ job: 'node', instance: 'a:9100' }, { job: 'node', instance: 'b:9100' }])), ['a:9100', 'b:9100']);
  assert.deepEqual(rowLabels(series([{ name: 'plex', instance: 'a' }, { name: 'immich', instance: 'a' }])), ['plex', 'immich']);
  assert.deepEqual(rowLabels(series([{ instance: 'a:9100' }])), ['a:9100']);
});

test('Prometheus : les machines sont demandées, et plusieurs lignes jugent leurs seuils sur la pire', async (t) => {
  const { base, asked } = await serve(t, (url) => {
    const query = url.searchParams.get('query') ?? '';
    if (query === 'node_uname_info') return vector([[{ job: 'Maison', instance: 'a:9100', nodename: 'm' }, 1], [{ job: 'NAS', instance: 'b:9100', nodename: 'n' }, 1]]);
    if (query.includes('windows_os_info')) return vector([]);
    if (query === 'count by (instance) (node_hwmon_temp_celsius)') return vector([[{ instance: 'a:9100' }, 4]]);
    if (query.startsWith('count by (instance) (node_filesystem_size_bytes{')) return vector([[{ instance: 'a:9100' }, 1], [{ instance: 'b:9100' }, 1]]);
    if (query === 'count(container_cpu_usage_seconds_total)') return vector([]);
    if (query.includes('group_left')) return vector([[{ instance: 'a:9100', job: 'Maison', nodename: 'm' }, 12], [{ instance: 'b:9100', job: 'NAS', nodename: 'n' }, 91]]);
    return vector([[{}, 7]]);
  });
  const source = { ...metricSource('prometheus'), id: 'p', url: base };
  const { machines, containers } = await metricChoices(source);
  assert.deepEqual(machines.map((m) => [m.name, m.missing.join('+')]), [['Maison', ''], ['NAS', 'temperature']]);
  assert.equal(containers, false, 'sans mesures de conteneurs, pas de cAdvisor');
  const [, values] = NODE_ALL.find(([name]) => name === 'Disque des machines');
  const items = [metricItem('p', { id: 'd', ...values }), metricItem('p', { id: 'e', ...values, below: true })];
  const { metrics } = await fetchMetrics({ sources: [source], items });
  assert.deepEqual(metrics.map((m) => [m.value, m.worst, m.rows.map((r) => r.label).join('+')]), [[91, 'NAS', 'Maison+NAS'], [12, 'Maison', 'Maison+NAS']]);
  assert.ok(asked.some((x) => (x.url.searchParams.get('query') ?? '').includes('group_left')));
});

test('MySpeed : le dernier test, sa courbe de la journée, et le mot de passe dans l’en-tête qu’il lit', async (t) => {
  const now = Date.now(), test = (hours, download, error) => ({ id: hours, ping: 9 + hours, download, upload: download - 3, created: new Date(now - hours * 3600e3).toISOString(), ...(error ? { error } : {}) });
  const { base, asked } = await serve(t, (url, req) => {
    if (url.pathname !== '/api/speedtests') return 404;
    if (req.headers['x-password'] !== encodeURIComponent('mot de passe')) return 401;
    return [test(0, 940, 'Échec'), test(1, 930), test(2, 910), test(30, 500)];
  });
  const source = { ...metricSource('myspeed'), id: 's', url: base, key: 'mot de passe' }, items = READY.myspeed.map(([name, v], i) => metricItem('s', { id: `x${i}`, name, ...v }));
  const { metrics, sourceErrors } = await fetchMetrics({ sources: [source], items }, { now });
  assert.deepEqual(sourceErrors, {});
  assert.deepEqual(metrics.map((m) => m.value), [930, 927, 10], 'le test échoué ne compte pas');
  assert.equal(metrics[0].curve.length, 2, 'seulement les tests des dernières 24 heures');
  assert.ok(metrics[0].curve[0][0] < metrics[0].curve[1][0], 'du plus ancien au plus récent');
  assert.equal(asked[0].url.searchParams.get('limit'), '500', 'avec une courbe, toute la journée');
  await assert.rejects(fetchMetrics({ sources: [{ ...source, key: 'faux' }], items }), /Clé refusée/);
});

test('une source MySpeed reste MySpeed une fois enregistrée', () => {
  const config = defaultConfig(), s = newSection('metrics');
  s.metrics.sources = [{ ...metricSource('myspeed'), url: 'http://nas:5216' }];
  config.sections.push(s);
  assert.equal(normalize(config).sections.at(-1).metrics.sources[0].type, 'myspeed');
});

test('les disques : un seul par périphérique, sous son nom le plus parlant ; le plus plein dit lequel il est', async (t) => {
  const disk = (instance, device, mountpoint, value) => ({ metric: { instance, job: instance, device, mountpoint, fstype: 'ext4' }, value: [1, String(value)] });
  const nas = [disk('nas', '/dev/md1', '/share/Media', 6), disk('nas', '/dev/md1', '/volume1', 6), disk('nas', '/dev/md1', '/share/Video', 6), disk('nas', '/dev/md0', '/volume0', 28)];
  assert.deepEqual(oneRowPerDisk(nas).map((x) => x.metric.mountpoint), ['/volume1', '/volume0']);
  const ha = [disk('ha', '/dev/sda7', '/etc/hosts', 15), disk('ha', '/dev/sda7', '/etc/hostname', 15)];
  assert.deepEqual(oneRowPerDisk(ha).map((x) => diskName(x.metric)), ['sda7'], 'monté seulement comme des fichiers : le nom du périphérique');
  assert.equal(diskName({ mountpoint: '/volume1', device: '/dev/mapper/cachedev_0' }), '/volume1');
  assert.deepEqual(rowLabels(oneRowPerDisk([disk('syno', '/dev/md0', '/', 19), disk('syno', '/dev/mapper/c0', '/volume1', 78)])), ['/', '/volume1']);
  assert.deepEqual(rowLabels([disk('nas', '/dev/a', '/', 1), disk('pi', '/dev/b', '/', 2)]), ['nas · /', 'pi · /'], 'deux machines, deux « / »');
  const { base } = await serve(t, (url) => (url.searchParams.get('query')?.startsWith('topk(1,') ? vector([[{ instance: 'syno', device: '/dev/mapper/c0', mountpoint: '/volume1' }, 78]]) : vector([[{}, 1]])));
  const source = { ...metricSource('prometheus'), id: 'p', url: base }, [, values] = NODE.find(([name]) => name === 'Disque');
  const { metrics } = await fetchMetrics({ sources: [source], items: [metricItem('p', { id: 'd', ...values, query: scoped(values.query, 'instance="syno"') })] });
  assert.deepEqual([metrics[0].value, metrics[0].detail], [78, '/volume1']);
});

test('MySpeed : une journée entière, page par page, et une courbe d’au plus une centaine de points', async (t) => {
  const now = Date.now(), all = Array.from({ length: 1500 }, (_, i) => ({ id: 2000 - i, download: 900 + (i % 7), upload: 800, ping: 10, created: new Date(now - i * 60e3).toISOString() }));
  const { base, asked } = await serve(t, (url) => {
    const limit = Number(url.searchParams.get('limit')), after = Number(url.searchParams.get('afterId') || Infinity);
    return all.filter((x) => x.id < after).slice(0, limit);
  });
  const source = { ...metricSource('myspeed'), id: 's', url: base }, curve = metricItem('s', { id: 'c', query: 'download', display: 'curve' });
  const { metrics } = await fetchMetrics({ sources: [source], items: [curve] }, { now });
  assert.equal(asked.length, 3, 'trois pages de 500 tests : la troisième dépasse 24 heures');
  assert.deepEqual(asked.map((x) => x.url.searchParams.get('afterId')), [null, '1501', '1001']);
  assert.ok(metrics[0].curve.length <= 96 && metrics[0].curve.length > 90);
  assert.ok(metrics[0].curve[0][0] < 0.02 && metrics[0].curve.at(-1)[0] > 0.99, 'du début à la fin de la journée');
  asked.length = 0;
  await fetchMetrics({ sources: [source], items: [metricItem('s', { id: 'n', query: 'ping' })] }, { now });
  assert.deepEqual(asked.map((x) => x.url.searchParams.get('limit')), ['10'], 'sans courbe, les derniers tests suffisent');
});
