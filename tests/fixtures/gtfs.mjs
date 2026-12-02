// Un horaire GTFS fabriqué de toutes pièces, et l'archive zip qui le porte : pour les essais (tests/transit.test.mjs) et le test de fumée.
import zlib from 'node:zlib';

// --- Une archive zip, écrite à la main : fichiers stockés ou compressés, et la forme ZIP64 au besoin ---
export function zip(files, { zip64 = false } = {}) {
  const parts = [], central = [];
  let offset = 0;
  files.forEach(([name, content], i) => {
    const data = Buffer.from(content, 'utf8'), method = i % 2 ? 0 : 8, packed = method ? zlib.deflateRawSync(data) : data, label = Buffer.from(name);
    const local = Buffer.alloc(30), localExtra = zip64 ? Buffer.alloc(20) : Buffer.alloc(0);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(zip64 ? 45 : 20, 4); local.writeUInt16LE(method, 8); local.writeUInt32LE(zlib.crc32(data), 14);
    local.writeUInt32LE(zip64 ? 0xffffffff : packed.length, 18); local.writeUInt32LE(zip64 ? 0xffffffff : data.length, 22);
    local.writeUInt16LE(label.length, 26); local.writeUInt16LE(localExtra.length, 28);
    if (zip64) { localExtra.writeUInt16LE(1, 0); localExtra.writeUInt16LE(16, 2); localExtra.writeBigUInt64LE(BigInt(data.length), 4); localExtra.writeBigUInt64LE(BigInt(packed.length), 12); }
    const entry = Buffer.alloc(46), extra = zip64 ? Buffer.alloc(28) : Buffer.alloc(0);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(45, 4); entry.writeUInt16LE(zip64 ? 45 : 20, 6); entry.writeUInt16LE(method, 10); entry.writeUInt32LE(zlib.crc32(data), 16);
    entry.writeUInt32LE(zip64 ? 0xffffffff : packed.length, 20); entry.writeUInt32LE(zip64 ? 0xffffffff : data.length, 24);
    entry.writeUInt16LE(label.length, 28); entry.writeUInt16LE(extra.length, 30); entry.writeUInt32LE(zip64 ? 0xffffffff : offset, 42);
    if (zip64) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); extra.writeBigUInt64LE(BigInt(data.length), 4); extra.writeBigUInt64LE(BigInt(packed.length), 12); extra.writeBigUInt64LE(BigInt(offset), 20); }
    parts.push(local, label, localExtra, packed);
    central.push(entry, label, extra);
    offset += 30 + label.length + localExtra.length + packed.length;
  });
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  if (!zip64) { end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16); return Buffer.concat([...parts, dir, end]); }
  const record = Buffer.alloc(56), locator = Buffer.alloc(20);
  record.writeUInt32LE(0x06064b50, 0); record.writeBigUInt64LE(44n, 4); record.writeUInt16LE(45, 12); record.writeUInt16LE(45, 14);
  record.writeBigUInt64LE(BigInt(files.length), 24); record.writeBigUInt64LE(BigInt(files.length), 32); record.writeBigUInt64LE(BigInt(dir.length), 40); record.writeBigUInt64LE(BigInt(offset), 48);
  locator.writeUInt32LE(0x07064b50, 0); locator.writeBigUInt64LE(BigInt(offset + dir.length), 8); locator.writeUInt32LE(1, 16);
  end.writeUInt16LE(0xffff, 8); end.writeUInt16LE(0xffff, 10); end.writeUInt32LE(0xffffffff, 12); end.writeUInt32LE(0xffffffff, 16);
  return Buffer.concat([...parts, dir, record, locator, end]);
}

// Une petite société, à Toronto (même fuseau que Montréal) : des autobus, et un métro « à fréquence ».
export const FEED = [
  ['gtfs/agency.txt', 'agency_id,agency_name,agency_url,agency_timezone\nA,Société d’essai,https://example.org,America/Toronto\n'],
  ['gtfs/routes.txt', 'route_id,agency_id,route_short_name,route_long_name,route_type,route_color,route_text_color\nR24,A,24,Sherbrooke,3,009EE0,FFFFFF\nR51,A,51,Édouard-Montpetit,3,,\nR1,A,1,Verte,1,008E4F,ffffff\nRX,A,X,Sans couleur,3,zzz,\n'],
  ['gtfs/stops.txt', '\uFEFFstop_id,stop_code,stop_name,stop_lat,stop_lon,location_type,parent_station\r\nS1,51001,Sherbrooke / Saint-Denis,45.5,-73.5,0,\r\nS2,51002,Sherbrooke / Berri,45.5,-73.5,0,\r\nS3,51003,Terminus Est,45.5,-73.5,0,\r\n'
    + 'STA,,Station Berri-UQAM,45.5,-73.5,1,\r\nP1,,Berri-UQAM direction Angrignon,45.5,-73.5,0,STA\r\nP2,,Berri-UQAM direction Honoré-Beaugrand,45.5,-73.5,0,STA\r\nS4,51004,"Place, des Arts",45.5,-73.5,0,\r\nS9,51009,Arrêt sans passage,45.5,-73.5,0,\r\n'],
  ['gtfs/trips.txt', 'route_id,service_id,trip_id,trip_headsign,direction_id\nR24,WK,T1,Est,0\nR24,WK,T2,Est,0\nR51,SAT,T3,Ouest,1\nR1,WK,T4,Angrignon,0\nR24,WK,T5,Est,0\nR24,WK,T6,Ouest,1\nR24,WK,T7,Est,0\nRX,WK,T8,"Centre-ville, via ""Saint-Denis""",0\n'],
  ['gtfs/stop_times.txt', 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,stop_headsign\n'
    + 'T1,08:00:00,08:00:00,S1,1,0,\nT1,,,S2,2,0,\nT1,08:20:00,08:20:00,S3,3,0,\n'
    + 'T2,25:10:00,25:10:00,S1,1,,\nT2,25:30:00,25:30:00,S3,2,,\n'
    + 'T3,09:00:00,09:00:00,S1,1,,\nT3,09:30:00,09:30:00,S4,2,,\n'
    + 'T4,08:00:00,08:00:00,P1,1,,\nT4,08:05:00,08:05:00,S3,2,,\n'
    + 'T5,08:30:00,08:30:00,S1,1,1,\nT5,08:40:00,08:40:00,S3,2,,\n'
    + 'T6,08:00:00,08:00:00,S3,1,,\nT6,08:20:00,08:20:00,S1,2,,\n'
    + 'T7,08:15:00,08:15:00,S1,1,,Est express\nT7,08:35:00,08:35:00,S3,2,,\n'
    + 'T8,08:45:00,08:45:00,S1,1,,\nT8,08:50:00,08:50:00,S4,2,,\n'],
  ['gtfs/frequencies.txt', 'trip_id,start_time,end_time,headway_secs\nT4,07:00:00,09:00:00,600\n'],
  ['gtfs/calendar.txt', 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nWK,1,1,1,1,1,0,0,20260101,20271231\nSAT,0,0,0,0,0,1,0,20260101,20271231\n'],
  ['gtfs/calendar_dates.txt', 'service_id,date,exception_type\nWK,20261225,2\nSAT,20261224,1\n'],
];
