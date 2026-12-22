import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Simple CRC-32 implementation
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const d = date || new Date();
  const time = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
  const dt = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  return { time, date: dt };
}

export function createZip(fileList, outputPath) {
  const localHeaders = [];
  const centralHeaders = [];
  let currentOffset = 0;

  for (const item of fileList) {
    // Normalise path to POSIX forward slashes
    const zipPath = item.zipPath.replace(/\\/g, '/');
    const pathBuf = Buffer.from(zipPath, 'utf8');
    const content = item.data;
    const crc = crc32(content);
    const uncompressedSize = content.length;

    const compressed = zlib.deflateRawSync(content, { level: 9 });
    const compressedSize = compressed.length;
    const { time, date } = dosDateTime(item.mtime);

    // Local file header (30 bytes + pathBuf.length)
    const localHeader = Buffer.alloc(30 + pathBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4);         // version needed: 2.0
    localHeader.writeUInt16LE(0x0800, 6);     // flags: UTF-8
    localHeader.writeUInt16LE(8, 8);          // compression method: DEFLATE
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedSize, 18);
    localHeader.writeUInt32LE(uncompressedSize, 22);
    localHeader.writeUInt16LE(pathBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);         // extra field len
    pathBuf.copy(localHeader, 30);

    localHeaders.push(localHeader, compressed);

    // Central directory header (46 bytes + pathBuf.length)
    const centralHeader = Buffer.alloc(46 + pathBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(0x0314, 4);     // version made by (UNIX + 2.0)
    centralHeader.writeUInt16LE(20, 6);         // version needed: 2.0
    centralHeader.writeUInt16LE(0x0800, 8);     // flags: UTF-8
    centralHeader.writeUInt16LE(8, 10);         // compression method: DEFLATE
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedSize, 20);
    centralHeader.writeUInt32LE(uncompressedSize, 24);
    centralHeader.writeUInt16LE(pathBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);         // extra field len
    centralHeader.writeUInt16LE(0, 32);         // comment len
    centralHeader.writeUInt16LE(0, 34);         // disk start
    centralHeader.writeUInt16LE(0, 36);         // internal attrs
    centralHeader.writeUInt32LE(0x81a40000, 38);// external attrs (-rw-r--r--)
    centralHeader.writeUInt32LE(currentOffset, 42); // relative offset of local header
    pathBuf.copy(centralHeader, 46);

    centralHeaders.push(centralHeader);
    currentOffset += localHeader.length + compressed.length;
  }

  const centralDirOffset = currentOffset;
  const centralDirSize = centralHeaders.reduce((sum, b) => sum + b.length, 0);

  // End of central directory record (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // signature
  eocd.writeUInt16LE(0, 4);          // disk number
  eocd.writeUInt16LE(0, 6);          // central dir disk
  eocd.writeUInt16LE(fileList.length, 8);  // entries on disk
  eocd.writeUInt16LE(fileList.length, 10); // total entries
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(centralDirOffset, 16);
  eocd.writeUInt16LE(0, 20);         // comment len

  const outBuf = Buffer.concat([...localHeaders, ...centralHeaders, eocd]);
  fs.writeFileSync(outputPath, outBuf);
  return outBuf.length;
}

// CLI runner
if (process.argv[1] && process.argv[1].endsWith('pack-zip.js')) {
  const rootDir = process.cwd();
  const outPath = process.argv[2] || path.join(rootDir, 'PawHealth-Source.zip');

  const includePaths = [
    'index.html',
    'styles.css',
    'app.js',
    'breeds.js',
    'storage.js',
    'vet-sharing.js',
    'health-records.js',
    'calendar-utils.js',
    'vision.js',
    'gemini-vision.js',
    'pdf.js',
    'pet-manager.js',
    'logs-manager.js',
    'reminders-manager.js',
    'scan-controller.js',
    'cloud-sync.js',
    'timeline-manager.js',
    'emergency-manager.js',
    'symptom-triage.js',
    'growth-analytics.js',
    'vet-prep.js',
    'photo-timeline.js',
    'household.js',
    'auth-db.js',
    'vite.config.js',
    'package.json',
    'package-lock.json',
    '.gitignore',
    'README.md',
    'tests',
    'test-images',
    'dist',
    'public',
    'scripts',
    'docs',
    '.github'
  ];

  function collectFiles(relPath, base = '') {
    const full = path.join(rootDir, relPath);
    if (!fs.existsSync(full)) return [];
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      const files = [];
      for (const entry of fs.readdirSync(full)) {
        if (entry === 'node_modules' || entry === '.git') continue;
        const subRel = path.join(relPath, entry);
        const subBase = base ? `${base}/${entry}` : (relPath + '/' + entry);
        files.push(...collectFiles(subRel, subBase));
      }
      return files;
    } else {
      const zipPath = base || relPath;
      return [{
        zipPath: zipPath.replace(/\\/g, '/'),
        data: fs.readFileSync(full),
        mtime: stat.mtime
      }];
    }
  }

  const allFiles = [];
  for (const p of includePaths) {
    allFiles.push(...collectFiles(p, p));
  }

  // Deduplicate by zipPath
  const seen = new Set();
  const deduped = [];
  for (const f of allFiles) {
    if (!seen.has(f.zipPath)) {
      seen.add(f.zipPath);
      deduped.push(f);
    }
  }

  const size = createZip(deduped, outPath);
  console.log(`✓ Packaged ${deduped.length} files into ${outPath} (${(size / 1024 / 1024).toFixed(2)} MB) with POSIX forward-slash paths.`);
}
