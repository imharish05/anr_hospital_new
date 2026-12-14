require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const axios = require('axios');

const SOURCE_ENV_PATH = 'c:\\Users\\Admin\\Downloads\\anr-garments-api.env';
const UPLOADS_ROOT = path.join(__dirname, '../uploads');

function parseEnvFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const env = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    env[key] = val;
  }
  return env;
}

function guessUploadSubdir(tableName, url) {
  const lowerUrl = url.toLowerCase();
  const lowerTable = tableName.toLowerCase();
  if (lowerUrl.includes('/banners/') || lowerTable.includes('banner')) return 'banners';
  if (lowerUrl.includes('/subcategories/') || lowerTable.includes('subcategor')) return 'subcategories';
  if (lowerUrl.includes('/categories/') || lowerTable.includes('categor')) return 'categories';
  if (lowerUrl.includes('/colors/') || lowerTable.includes('color')) return 'colors';
  if (lowerUrl.includes('/embroidery/') || lowerTable.includes('embroid')) return 'embroidery';
  if (lowerUrl.includes('/products/') || lowerTable.includes('product') || lowerTable.includes('variant')) return 'products';
  return 'others';
}

function getSafeFilename(url) {
  try {
    const parsed = new URL(url);
    const base = path.basename(parsed.pathname);
    if (base && base.includes('.')) return base;
    return `${base || 'image'}_${Date.now()}.jpg`;
  } catch {
    return `image_${Date.now()}.jpg`;
  }
}

const downloadedCache = new Map(); // url -> localPath (e.g. /uploads/products/abc.jpg)

async function downloadCloudinaryUrl(url, tableName) {
  if (downloadedCache.has(url)) return downloadedCache.get(url);

  const subdir = guessUploadSubdir(tableName, url);
  const dirPath = path.join(UPLOADS_ROOT, subdir);
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });

  const filename = getSafeFilename(url);
  const destPath = path.join(dirPath, filename);
  const localRelPath = `/uploads/${subdir}/${filename}`;

  if (!fs.existsSync(destPath)) {
    try {
      const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
      fs.writeFileSync(destPath, response.data);
      console.log(`  [DL] ${url} -> ${localRelPath}`);
    } catch (err) {
      console.error(`  [ERR] Failed to download ${url}: ${err.message}`);
      return url; // keep original if download fails
    }
  } else {
    console.log(`  [SKIP] Already exists: ${localRelPath}`);
  }

  downloadedCache.set(url, localRelPath);
  return localRelPath;
}

const CLOUDINARY_REGEX = /https?:\/\/res\.cloudinary\.com\/[^\s"'\\\]\}]+/g;

async function replaceCloudinaryInValue(val, tableName) {
  if (typeof val === 'string') {
    const matches = val.match(CLOUDINARY_REGEX);
    if (!matches) return { changed: false, value: val };
    let updated = val;
    for (const url of matches) {
      const localPath = await downloadCloudinaryUrl(url, tableName);
      updated = updated.split(url).join(localPath);
    }
    return { changed: updated !== val, value: updated };
  }
  if (val && typeof val === 'object' && !Buffer.isBuffer(val) && !(val instanceof Date)) {
    const jsonStr = JSON.stringify(val);
    const matches = jsonStr.match(CLOUDINARY_REGEX);
    if (!matches) return { changed: false, value: val };
    let updatedStr = jsonStr;
    for (const url of matches) {
      const localPath = await downloadCloudinaryUrl(url, tableName);
      updatedStr = updatedStr.split(url).join(localPath);
    }
    return { changed: updatedStr !== jsonStr, value: JSON.parse(updatedStr) };
  }
  return { changed: false, value: val };
}

async function main() {
  const srcEnv = parseEnvFile(SOURCE_ENV_PATH);

  console.log('Connecting to Source TiDB...');
  const srcConn = await mysql.createConnection({
    host: srcEnv.DB_HOST,
    port: Number(srcEnv.DB_PORT) || 4000,
    user: srcEnv.DB_USER,
    password: srcEnv.DB_PASSWORD,
    database: srcEnv.DB_NAME,
    ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
  });

  console.log('Connecting to Target Local MySQL...');
  const targetDbName = process.env.DB_NAME || 'anr_garments_db';
  const tgtConn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  await tgtConn.query(`CREATE DATABASE IF NOT EXISTS \`${targetDbName}\``);
  await tgtConn.query(`USE \`${targetDbName}\``);
  await tgtConn.query('SET FOREIGN_KEY_CHECKS = 0');

  const [tables] = await srcConn.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  const tableNames = tables.map((r) => r[tableKey]);

  console.log(`Found ${tableNames.length} tables: ${tableNames.join(', ')}`);

  for (const table of tableNames) {
    await tgtConn.query(`DROP TABLE IF EXISTS \`${table}\``);
  }

  for (const table of tableNames) {
    console.log(`\nSyncing table: ${table}`);
    const [[createRes]] = await srcConn.query(`SHOW CREATE TABLE \`${table}\``);
    let createSql = createRes['Create Table'];
    // Remove TiDB-specific comments/annotations and make FK constraint names globally unique for MySQL
    createSql = createSql.replace(/\/\*!T![^*]*\*\//g, '');
    createSql = createSql.replace(/CONSTRAINT `(fk_\d+)`/g, `CONSTRAINT \`${table}_$1\``);

    await tgtConn.query(createSql);

    const [rows] = await srcConn.query(`SELECT * FROM \`${table}\``);
    console.log(`  Fetched ${rows.length} rows`);

    if (rows.length === 0) continue;

    // Process Cloudinary URLs in rows
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      for (const col of Object.keys(row)) {
        const res = await replaceCloudinaryInValue(row[col], table);
        if (res.changed) {
          row[col] = res.value;
        }
      }
    }

    const columns = Object.keys(rows[0]);
    const colList = columns.map((c) => `\`${c}\``).join(', ');

    // Insert in batches of 100
    const batchSize = 100;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      const values = batch.map((row) =>
        columns.map((c) => {
          const v = row[c];
          if (v !== null && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Date)) {
            return JSON.stringify(v);
          }
          return v;
        })
      );
      await tgtConn.query(`INSERT INTO \`${table}\` (${colList}) VALUES ?`, [values]);
    }
    console.log(`  Inserted ${rows.length} rows into ${table}`);
  }

  await tgtConn.query('SET FOREIGN_KEY_CHECKS = 1');
  await srcConn.end();
  await tgtConn.end();
  console.log(`\nSync complete! Downloaded ${downloadedCache.size} unique images to Server/uploads.`);
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
