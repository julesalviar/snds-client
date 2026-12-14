// Generates the committed e2e seed from snds_dev (tenant data) and snds (shared data).
// Runs inside the Mongo container: mongosh --quiet --file generate.mongosh.js
// Reads the JSON file named by SNDS_E2E_CONFIG. Only READS the source databases.
const fs = require('fs');
if (!process.env.SNDS_E2E_CONFIG) throw new Error('SNDS_E2E_CONFIG is not set: run this through e2e/full/db.ts.');
const cfg = JSON.parse(fs.readFileSync(process.env.SNDS_E2E_CONFIG, 'utf8'));
const crypto = require('crypto');
const OUT = cfg.outDir;
const TENANT_SRC = cfg.tenantSourceDb; // snds_dev
const SHARED_SRC = cfg.sharedSourceDb; // snds
const PW_HASH = cfg.passwordHash;
const PLACEHOLDER_IMAGE = '/assets/deped.png';

// Collections left out entirely (logs, usage, tokens). Their indexes are still kept.
const DROP_DOCS = new Set(['login_audits', 'openrouter_usage', 'registration_tokens', 'image_uploads', 'active_visitors']);
const TEST_ROLES = ['systemAdmin', 'divisionAdmin', 'schoolAdmin', 'stakeholder', 'programHolder', 'officeAdmin', 'officeAdminAssistant'];

const pad = (n, w = 3) => String(n).padStart(w, '0');
const hashOf = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

// Scrub emails and PH phone numbers left in free text.
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}|\(0\d{1,2}\)\s?\d{3}[\s-]?\d{4}/g;
function scrub(v) {
  if (typeof v === 'string') {
    const noEmails = v.replace(EMAIL_RE, (m) => (/@(e2e|example)\.test$/i.test(m) ? m : 'redacted@e2e.test'));
    return replaceNames(noEmails.replace(PHONE_RE, '09000000000'));
  }
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === 'object' && !v._bsontype && !(v instanceof Date)) {
    for (const k of Object.keys(v)) v[k] = scrub(v[k]);
  }
  return v;
}

function indexesOf(d, c) {
  return d.getCollection(c).getIndexes().filter((i) => i.name !== '_id_').map((i) => {
    const { v, ns, ...rest } = i;
    return rest;
  });
}

function write(dbFolder, coll, docs, indexes) {
  fs.mkdirSync(`${OUT}/${dbFolder}`, { recursive: true });
  fs.writeFileSync(`${OUT}/${dbFolder}/${coll}.json`, EJSON.stringify(docs, null, 1, { relaxed: true }) + '\n');
  fs.writeFileSync(`${OUT}/${dbFolder}/${coll}.indexes.json`, EJSON.stringify(indexes, null, 1, { relaxed: true }) + '\n');
}

const manifest = { generatedAt: new Date().toISOString(), tenantSourceDb: TENANT_SRC, sharedSourceDb: SHARED_SRC, tenant: {}, shared: {} };
const t = db.getSiblingDB(TENANT_SRC);
const all = (c) => t.getCollection(c).find().sort({ _id: 1 }).toArray();

// ---- dictionary of real person names -> synthetic names, applied to every string in the seed.
// Built from person fields before anything is rewritten. School names are public and kept.
const schoolNames = new Set(all('schools').map((x) => String(x.schoolName || '').trim().toLowerCase()));
const nameDict = new Map();
let personSeq = 0;
function rememberPerson(value, synthetic) {
  if (typeof value !== 'string') return;
  const key = value.trim().toLowerCase();
  if (key.length < 5 || !/\s/.test(key) || schoolNames.has(key) || nameDict.has(key)) return;
  personSeq += 1;
  nameDict.set(key, synthetic || `E2E Person ${pad(personSeq)}`);
}
for (const x of all('schools')) rememberPerson(x.accountablePerson);
for (const x of all('aips')) rememberPerson(x.responsiblePerson);
for (const x of all('engagements')) rememberPerson(x.signatoryName);
for (const x of all('immersion_info')) {
  rememberPerson(x.contactPerson);
  for (const v of x.venues || []) { rememberPerson(v.contactPerson); rememberPerson(v.immersionCoordinator); }
}
for (const x of all('internal_reference_data')) for (const c of (x.value && x.value.contacts) || []) rememberPerson(c.name);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let dictRe = null;
function buildDictRe() {
  const keys = [...nameDict.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
  dictRe = keys.length ? new RegExp(keys.join('|'), 'gi') : null;
}
const replaceNames = (str) => (dictRe ? str.replace(dictRe, (m) => nameDict.get(m.toLowerCase()) || m) : str);

// ---- users: synthetic identities, shared test password, one test account per role.
const users = all('users');
const userMap = {}; // old userName/email (lowercase) -> { userName, email }
const perRole = {};
const ROLE_LABEL = (r) => r.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
for (const u of users) {
  const role = u.activeRole || u.role || 'user';
  perRole[role] = (perRole[role] || 0) + 1;
  const n = perRole[role];
  // snds-service stores userName lowercased and lowercases the login identifier.
  const userName = `${role}.${pad(n)}`.toLowerCase();
  const email = `${userName}@e2e.test`.toLowerCase();
  if (u.userName) userMap[String(u.userName).toLowerCase()] = { userName, email };
  if (u.email) userMap[String(u.email).toLowerCase()] = { userName, email };
  u.userName = userName;
  u.email = email;
  const syntheticName = `E2E ${ROLE_LABEL(role)} ${pad(n)}`;
  rememberPerson(u.name, syntheticName);
  u.name = syntheticName;
  if ('address' in u) u.address = 'E2E Test Address, General Santos City';
  if ('contactNumber' in u) u.contactNumber = '09000000000';
  if (u.stakeholderKey) u.stakeholderKey = `e2e-${u._id.toHexString()}`;
  u.password = PW_HASH;
  for (const k of ['avatarUrl', 'emailConfirmationToken', 'emailConfirmationTokenExpires', 'passwordResetToken', 'passwordResetTokenExpires']) delete u[k];
}

const offices = all('offices');
const accounts = [];
function designate(user, key, roles) {
  user.userName = `e2e.${key}`.toLowerCase();
  user.email = `e2e.${key}@e2e.test`.toLowerCase();
  user.name = `E2E ${ROLE_LABEL(key)} Account`;
  user.emailVerified = true;
  accounts.push({ key, userName: user.userName, email: user.email, activeRole: user.activeRole, roles });
}
// Dedicated single-role accounts (fixed ids), so role checks are unambiguous.
// Role-specific fields (school, sector, offices, tags) are copied from a real user with that role.
const ROLE_FIELDS = ['schoolId', 'sector', 'subsector', 'officeIds', 'tags'];
TEST_ROLES.forEach((role, i) => {
  const template = users.find((x) => (x.activeRole || x.role) === role) || {};
  const u = {
    _id: ObjectId(`e2e0000000000000000000${pad(i + 1, 2)}`),
    role, roles: [role], activeRole: role,
    address: 'E2E Test Address, General Santos City', contactNumber: '09000000000',
    password: PW_HASH, tokenVersion: 0,
    createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'), __v: 0,
  };
  for (const f of ROLE_FIELDS) if (template[f] !== undefined) u[f] = template[f];
  if (role.startsWith('officeAdmin') && !u.officeIds && offices.length) u.officeIds = [offices[0]._id.toHexString()];
  if (role === 'stakeholder') u.stakeholderKey = `e2e-${u._id.toHexString()}`;
  users.push(u);
  designate(u, role, [role]);
});
const multi = users.filter((x) => (x.roles || []).length >= 6 && !String(x.userName).startsWith('e2e.'))[0];
if (multi) designate(multi, 'multiRole', multi.roles);
users.sort((a, b) => a._id.toHexString().localeCompare(b._id.toHexString()));

const mapIdentity = (value) => {
  const m = value && userMap[String(value).toLowerCase()];
  return m || null;
};

// ---- per-collection transforms
const transforms = {
  users: () => users,
  schools: (docs) => docs.map((s, i) => {
    s.accountablePerson = `E2E Principal ${pad(i + 1)}`;
    if ('contactNumber' in s) s.contactNumber = '09000000000';
    if ('officialEmailAddress' in s) s.officialEmailAddress = `school.${pad(i + 1)}.${s.schoolId}@e2e.test`;
    for (const k of ['password', 'profileDocUrl', 'logoUrl']) delete s[k];
    return s;
  }),
  aips: (docs) => docs.map((a) => { if (a.responsiblePerson) a.responsiblePerson = 'E2E Responsible Person'; return a; }),
  engagements: (docs) => docs.map((e) => { if (e.signatoryName) e.signatoryName = 'E2E Signatory'; return e; }),
  immersion_info: (docs) => docs.map((d) => {
    d.contactPerson = 'E2E Contact Person';
    d.contactNumber = '09000000000';
    (d.venues || []).forEach((v, i) => {
      v.companyName = `E2E Partner Company ${i + 1}`;
      v.companyAddress = 'E2E Test Address';
      v.contactPerson = 'E2E Contact Person';
      v.contactNumber = '09000000000';
      v.immersionCoordinator = 'E2E Coordinator';
    });
    return d;
  }),
  internal_reference_data: (docs) => docs.map((d) => {
    if (d.value && Array.isArray(d.value.contacts)) {
      d.value.contacts = d.value.contacts.map((c, i) => ({
        ...c, name: `E2E Contact ${i + 1}`, email: `contact${i + 1}@e2e.test`,
        mobile: '09000000000', landline: '(083) 000 0000', image: PLACEHOLDER_IMAGE,
      }));
    }
    return d;
  }),
  change_requests: (docs) => docs.map((d) => {
    for (const side of ['before', 'after']) {
      const s = d.snapshot && d.snapshot[side];
      if (!s) continue;
      const m = mapIdentity(s.email) || mapIdentity(s.userName);
      s.email = m ? m.email : `changed.${hashOf(s.email).slice(0, 8)}@e2e.test`;
      s.userName = m ? m.userName : `changed.${hashOf(s.userName).slice(0, 8)}`;
    }
    return d;
  }),
  user_invites: (docs) => docs.map((d, i) => {
    d.email = `invite.${pad(i + 1)}@e2e.test`;
    d.token = hashOf(`invite-${d._id.toHexString()}`);
    return d;
  }),
  ppa_plans: (docs) => docs.map((d) => {
    if (Array.isArray(d.reportUrls)) d.reportUrls = d.reportUrls.map((_, i) => `https://example.test/ppa-report-${i + 1}.pdf`);
    return d;
  }),
  school_needs: (docs) => docs.map((d) => {
    (d.images || []).forEach((img) => { img.originalUrl = PLACEHOLDER_IMAGE; img.thumbnailUrl = PLACEHOLDER_IMAGE; });
    return d;
  }),
};

buildDictRe();

for (const c of t.getCollectionNames().sort()) {
  if (c === 'tenants') continue; // tenants live in the shared database
  let docs = DROP_DOCS.has(c) ? [] : all(c);
  if (transforms[c]) docs = transforms[c](docs);
  docs = docs.map(scrub);
  write('tenant', c, docs, indexesOf(t, c));
  manifest.tenant[c] = docs.length;
}

// ---- shared database: config-like data copied as is, plus the e2e tenant.
const s = db.getSiblingDB(SHARED_SRC);
for (const c of s.getCollectionNames().sort()) {
  let docs = DROP_DOCS.has(c) ? [] : s.getCollection(c).find().sort({ _id: 1 }).toArray();
  if (c === 'tenants') {
    // The e2e server only hosts the e2e tenant; other tenants are left out.
    const dev = docs.find((x) => x.tenantCode === 'dev') || {};
    docs = [];
    docs.push({
      _id: ObjectId('e2e0000000000000000000ff'), tenantName: 'E2E Testing', tenantCode: cfg.e2eTenant,
      active: true, production: false, url: cfg.e2eAppOrigin, region: 'E2E TESTING',
      calendarType: dev.calendarType || 'schoolYear',
      createdAt: new Date('2026-01-01T00:00:00Z'), updatedAt: new Date('2026-01-01T00:00:00Z'), __v: 0,
    });
  }
  docs = docs.map(scrub);
  write('shared', c, docs, indexesOf(s, c));
  manifest.shared[c] = docs.length;
}

fs.writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(`${OUT}/accounts.json`, JSON.stringify({ password: cfg.password, accounts }, null, 2) + '\n');
print(JSON.stringify({ tenant: manifest.tenant, shared: manifest.shared, accounts: accounts.length }));
null;
