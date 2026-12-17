// Resets the e2e Mongo server from the committed seed. Runs inside the e2e container:
//   mongosh --quiet --file load.mongosh.js
// Reads the JSON file named by SNDS_E2E_CONFIG: { seedDir, sharedDb, tenantDb, allowedDatabases }.
//
// Safety: refuses to run if the server holds any database outside allowedDatabases,
// e.g. snds_dev. That means this is not the dedicated e2e server.
const fs = require('fs');
if (!process.env.SNDS_E2E_CONFIG) throw new Error('SNDS_E2E_CONFIG is not set: run this through e2e/full/db.ts.');
const cfg = JSON.parse(fs.readFileSync(process.env.SNDS_E2E_CONFIG, 'utf8'));

const present = db.adminCommand({ listDatabases: 1, nameOnly: true }).databases.map((d) => d.name);
const unexpected = present.filter((n) => !cfg.allowedDatabases.includes(n));
if (unexpected.length) {
  throw new Error(`Refusing to reset: this server also holds ${unexpected.join(', ')}. It is not the dedicated e2e server.`);
}

function collections(folder) {
  return fs.readdirSync(`${cfg.seedDir}/${folder}`)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.indexes.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .sort();
}
const read = (folder, c, suffix = '') =>
  EJSON.parse(fs.readFileSync(`${cfg.seedDir}/${folder}/${c}${suffix}.json`, 'utf8'), { relaxed: true });

function reload(dbName, folder) {
  const d = db.getSiblingDB(dbName);
  d.dropDatabase();
  const counts = {};
  for (const c of collections(folder)) {
    d.createCollection(c);
    const docs = read(folder, c);
    if (docs.length) d.getCollection(c).insertMany(docs, { ordered: true });
    for (const { key, ...opts } of read(folder, c, '.indexes')) d.getCollection(c).createIndex(key, opts);
    counts[c] = d.getCollection(c).countDocuments();
  }
  return counts;
}

print(JSON.stringify({ shared: reload(cfg.sharedDb, 'shared'), tenant: reload(cfg.tenantDb, 'tenant') }));
null;
