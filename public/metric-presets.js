// Préréglages de la carte Mesures : ce qu'on lit d'une machine (Linux, Windows), de Pi-hole, de Portainer, de MySpeed. Module sans
// interface, partagé avec les essais.

/**
 * Les vrais disques d'une machine : ni mémoire (tmpfs, zram), ni image système (squashfs, loop, rootfs), ni dossier de démarrage, ni montage
 * de Docker ou d'un NAS (« /volume1/@docker », « /volume1/.@plugins »). Un même disque monté à plusieurs endroits (les partages d'un NAS)
 * ne fait qu'une ligne : voir oneRowPerDisk, côté serveur.
 */
export const REAL_DISKS = 'fstype!~"tmpfs|ramfs|devtmpfs|overlay|squashfs|nsfs|fuse.*|proc|sysfs|autofs|iso9660|rootfs",device!~"/dev/(zram|loop|ram).*",mountpoint!~"/boot.*|/run.*|/tmp|/tmp/.*|/var/lib/docker/.*|/snap/.*|.*/[.]?@.*"';
/** Ce qu'on mesure d'une machine Linux (node_exporter). « § » marque la place de ce qui désigne la machine (voir scoped). */
export const NODE = [
  ['Processeur', { query: '100 - avg(rate(node_cpu_seconds_total{mode="idle"§}[5m])) * 100', unit: '%', display: 'curve', warn: 75, alert: 90 }],
  ['Mémoire', { query: '(1 - node_memory_MemAvailable_bytes{§} / node_memory_MemTotal_bytes{§}) * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 92 }],
  // Le disque le plus plein, plutôt que « / » : sur un NAS, c'est le volume des données qui compte, pas la petite partition du système.
  ['Disque', { query: `topk(1, 100 - node_filesystem_avail_bytes{${REAL_DISKS}§} / node_filesystem_size_bytes{${REAL_DISKS}§} * 100)`, unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 90, needs: 'disk' }],
  ['Disques', { query: `100 - node_filesystem_avail_bytes{${REAL_DISKS}§} / node_filesystem_size_bytes{${REAL_DISKS}§} * 100`, unit: '%', decimals: 0, warn: 80, alert: 90, needs: 'disk' }],
  ['Charge', { query: 'node_load5{§}', decimals: 2 }],
  ['En marche depuis', { query: 'time() - node_boot_time_seconds{§}', unit: 'durée' }],
  ['Réseau reçu', { query: 'sum(rate(node_network_receive_bytes_total{device!~"lo|veth.*|br-.*|docker.*"§}[5m]))', unit: 'octets/s', display: 'curve' }],
  ['Réseau envoyé', { query: 'sum(rate(node_network_transmit_bytes_total{device!~"lo|veth.*|br-.*|docker.*"§}[5m]))', unit: 'octets/s', display: 'curve' }],
  ['Température', { query: 'max(node_hwmon_temp_celsius{§})', unit: '°C', decimals: 0, warn: 75, alert: 90, needs: 'temperature' }]];
/** Les mêmes, une ligne par machine ; chacune y porte le nom que Prometheus lui donne. */
export const NODE_ALL = [
  ['Processeur des machines', { query: '(100 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100) * on (instance) group_left (job, nodename) node_uname_info', unit: '%', decimals: 0, warn: 75, alert: 90 }],
  ['Mémoire des machines', { query: '(1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes) * 100 * on (instance) group_left (nodename) node_uname_info', unit: '%', decimals: 0, warn: 80, alert: 92 }],
  ['Disque des machines', { query: `max by (instance) (100 - node_filesystem_avail_bytes{${REAL_DISKS}} / node_filesystem_size_bytes{${REAL_DISKS}} * 100) * on (instance) group_left (job, nodename) node_uname_info`, unit: '%', decimals: 0, warn: 80, alert: 90 }],
  ['Température des machines', { query: 'max by (instance) (node_hwmon_temp_celsius) * on (instance) group_left (job, nodename) node_uname_info', unit: '°C', decimals: 0, warn: 75, alert: 90 }],
  ['Machines en marche depuis', { query: '(time() - node_boot_time_seconds) * on (instance) group_left (nodename) node_uname_info', unit: 'durée' }]];
/** Une machine Windows (windows_exporter) : les noms d'avant et d'après la version 0.30 sont tous deux compris. */
export const WINDOWS = [
  ['Processeur', { query: '100 - avg(rate(windows_cpu_time_total{mode="idle"§}[5m])) * 100', unit: '%', display: 'curve', warn: 75, alert: 90 }],
  ['Mémoire', { query: '100 - (windows_memory_physical_free_bytes{§} / windows_memory_physical_total_bytes{§} * 100 or windows_os_physical_memory_free_bytes{§} / windows_cs_physical_memory_bytes{§} * 100)', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 92 }],
  ['Disque C:', { query: '100 - windows_logical_disk_free_bytes{volume="C:"§} / windows_logical_disk_size_bytes{volume="C:"§} * 100', unit: '%', display: 'gauge', decimals: 0, warn: 80, alert: 90 }],
  ['En marche depuis', { query: 'time() - (windows_system_boot_time_timestamp_seconds{§} or windows_system_system_up_time{§})', unit: 'durée' }],
  ['Réseau reçu', { query: 'sum(rate(windows_net_bytes_received_total{§}[5m]))', unit: 'octets/s', display: 'curve' }],
  ['Réseau envoyé', { query: 'sum(rate(windows_net_bytes_sent_total{§}[5m]))', unit: 'octets/s', display: 'curve' }]];
/** Une requête pour cette machine (`matcher` : « instance="…" »), ou pour toutes. */
export const scoped = (query, matcher = '') => query.replace(/\{§\}/g, matcher ? `{${matcher}}` : '').replace(/§/g, matcher ? `,${matcher}` : '');
export const READY = {
  prometheus: [['Serveur (node_exporter)'], ...NODE.map(([name, { needs, ...values }]) => [name, { ...values, query: scoped(values.query) }]),
    ['Conteneurs (cAdvisor)'],
    ['Conteneurs les plus actifs', { query: 'topk(5, sum by (name) (rate(container_cpu_usage_seconds_total{name!=""}[5m])) * 100)', unit: '%' }],
    ['Mémoire des conteneurs', { query: 'topk(5, sum by (name) (container_memory_working_set_bytes{name!=""}))', unit: 'octets' }],
    ['Prometheus'],
    ['Cibles en panne', { query: 'count(up == 0) or vector(0)', decimals: 0, alert: 1 }]],
  pihole: [['Requêtes bloquées', { query: 'percent', unit: '%', display: 'gauge' }], ['Requêtes du jour', { query: 'queries', decimals: 0 }], ['Bloquées du jour', { query: 'blocked', decimals: 0 }], ['Appareils actifs', { query: 'clients', decimals: 0 }], ['Domaines bloqués', { query: 'domains', decimals: 0 }]],
  portainer: [['Conteneurs en marche', { query: 'running', decimals: 0 }], ['Conteneurs arrêtés', { query: 'stopped', decimals: 0 }], ['Conteneurs en difficulté', { query: 'unhealthy', decimals: 0, alert: 1 }]],
  myspeed: [['Débit reçu', { query: 'download', unit: 'Mbit/s', decimals: 0, display: 'curve', below: true }], ['Débit envoyé', { query: 'upload', unit: 'Mbit/s', decimals: 0, display: 'curve', below: true }], ['Latence', { query: 'ping', unit: 'ms', decimals: 0 }]],
  json: [],
};
