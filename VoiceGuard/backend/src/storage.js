const {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} = require("node:crypto");
const {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} = require("node:fs");
const { spawn } = require("node:child_process");
const { join, resolve } = require("node:path");
const { createInterface } = require("node:readline");
const { once } = require("node:events");

const root = resolve(__dirname, "../..");
// Prefer a project environment, then the per-user installation, then the active Python.
const executable = process.platform === "win32" ? "Scripts/python.exe" : "bin/python";
const python =
  process.env.PYTHON_PATH ||
  [
    join(root, ".venv", executable),
    join(root, "backend/.venv", executable),
    join(process.env.LOCALAPPDATA || require("node:os").homedir(), "VoiceGuard/venv", executable),
  ].find((file) => existsSync(file)) ||
  (process.platform === "win32" ? "python" : "python3");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const created = () => new Date().toISOString();

function localKey(folder, name) {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, name);
  if (!existsSync(file))
    writeFileSync(file, randomBytes(32), { flag: "wx", mode: 0o600 });
  const key = readFileSync(file);
  if (key.length !== 32) throw Error("Invalid VoiceGuard key file.");
  return key;
}

function vault(key) {
  return {
    seal(text) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
    },
    open(value) {
      const data = Buffer.from(value, "base64");
      const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
      cipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString("utf8");
    },
  };
}

// A single sequence preserves legacy numeric IDs and gives incidents short receipt numbers.
async function nextId(db) {
  const counter = await db
    .collection("metadata")
    .findOneAndUpdate(
      { _id: "sequence" },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: "after" },
    );
  return counter.value;
}

// The API stays closed until the import marker is committed. Interrupted runs can safely retry.
async function migrate(db, folder, secret) {
  const meta = db.collection("metadata");
  if (await meta.findOne({ _id: "schema" })) return;
  let maximum = 0;
  if (existsSync(join(folder, "voiceguard.db"))) {
    const child = spawn(
      python,
      ["-B", join(root, "backend/import_legacy.py"), folder],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    const ended = once(child, "close");
    try {
      for await (const line of createInterface({ input: child.stdout })) {
        const [collection, item] = JSON.parse(line);
        if (collection === "families") {
          item.encrypted_word = secret.seal(item.word);
          delete item.word;
        }
        maximum = Math.max(maximum, item._id);
        await db
          .collection(collection)
          .replaceOne({ _id: item._id }, item, { upsert: true });
      }
      const [status] = await ended;
      if (status !== 0)
        throw Error(
          "Import failed. Keep voiceguard.db and family.key together and retry.",
        );
    } finally {
      if (child.exitCode === null) child.kill();
    }
  }
  await meta.updateOne(
    { _id: "sequence" },
    { $max: { value: maximum } },
    { upsert: true },
  );
  await meta.insertOne({ _id: "schema", version: 2, created: created() });
}

async function prepare(db, folder, { external = false, key } = {}) {
  if (key && !/^[a-f\d]{64}$/i.test(key))
    throw Object.assign(Error("FAMILY_KEY must be 64 hex characters."), {
      code: "FAMILY_KEY",
    });
  const bytes = key
    ? Buffer.from(key, "hex")
    : localKey(folder, "phrase-v2.key");
  const secret = vault(bytes);
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db
      .collection("sessions")
      .createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    db.collection("sessions").createIndex({ user_id: 1 }),
    db.collection("families").createIndex({ members: 1 }),
    db
      .collection("families")
      .createIndex({ "invite.digest": 1 }, { unique: true, sparse: true }),
    db.collection("analyses").createIndex({ user_id: 1, _id: -1 }),
    db.collection("incidents").createIndex({ user_id: 1, _id: -1 }),
  ]);
  if (external) {
    // A user-supplied database must never receive a local profile automatically.
    const marker = await db
      .collection("metadata")
      .findOneAndUpdate(
        { _id: "family-key" },
        { $setOnInsert: { fingerprint: digest(bytes) } },
        { upsert: true, returnDocument: "after" },
      );
    if (marker.fingerprint !== digest(bytes))
      throw Object.assign(
        Error("Use the original FAMILY_KEY for this database."),
        {
          code: "FAMILY_KEY",
        },
      );
  } else await migrate(db, folder, secret);
  return secret;
}
module.exports = { root, python, created, digest, localKey, prepare, nextId };
