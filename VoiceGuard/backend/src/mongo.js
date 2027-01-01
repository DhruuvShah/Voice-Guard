const { MongoClient } = require("mongodb");
const { spawn } = require("node:child_process");
const { createServer } = require("node:net");
const { once } = require("node:events");
const { join } = require("node:path");
const {
  mkdirSync,
  existsSync,
  writeFileSync,
  statSync,
  readdirSync,
} = require("node:fs");
const { localKey, prepare } = require("./storage");

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function mongoExecutable() {
  const base = join(
    process.env.ProgramFiles || "C:\\Program Files",
    "MongoDB",
    "Server",
  );
  if (process.platform === "win32" && existsSync(base)) {
    const versions = readdirSync(base).sort((a, b) =>
      b.localeCompare(a, undefined, { numeric: true }),
    );
    const binary = versions
      .map((v) => join(base, v, "bin", "mongod.exe"))
      .find((file) => existsSync(file));
    if (binary) return binary;
  }
  return "mongod";
}

// A blank URI uses the installed MongoDB binary and a private local data directory.
async function startMongo(folder) {
  const dir = join(folder, "mongodb");
  mkdirSync(dir, { recursive: true });
  const password = localKey(folder, "mongo-v2.key").toString("hex");
  const marker = join(dir, "initialized");
  const port = await freePort();
  const uri = "mongodb://127.0.0.1:" + port;
  const log = join(folder, "database.log");
  if (existsSync(log) && statSync(log).size > 5_000_000) writeFileSync(log, "");
  const child = spawn(
    mongoExecutable(),
    [
      "--bind_ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--auth",
      "--dbpath",
      dir,
      "--logpath",
      log,
      "--logappend",
      "--wiredTigerCacheSizeGB",
      "0.25",
      "--setParameter",
      "diagnosticDataCollectionEnabled=false",
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const ended = once(child, "exit").catch(() => []);
  if (!child.pid)
    throw Error("Install MongoDB Community or set MONGO_URI in backend/.env.");
  const options = {
    directConnection: true,
    serverSelectionTimeoutMS: 25000,
    connectTimeoutMS: 3500,
  };
  const client = new MongoClient(uri, {
    ...options,
    auth: { username: "voiceguard", password },
    authSource: "admin",
  });
  let connected = false;
  async function close() {
    if (connected && child.exitCode === null) {
      // The server closes its own connection during a successful shutdown.
      await client
        .db("admin")
        .command({ shutdown: 1, force: true, timeoutSecs: 0 })
        .catch(() => {});
    }
    await client.close();
    if (child.exitCode === null) {
      const timer = setTimeout(() => child.kill(), connected ? 10000 : 10);
      await ended;
      clearTimeout(timer);
    }
  }
  try {
    if (!existsSync(marker)) {
      const init = new MongoClient(uri, options);
      try {
        await init.db("admin").command({
          createUser: "voiceguard",
          pwd: password,
          roles: [
            { role: "hostManager", db: "admin" },
            { role: "userAdminAnyDatabase", db: "admin" },
          ],
        });
      } catch (error) {
        if (error.code !== 13) throw error;
      } finally {
        await init.close();
      }
    }
    await client.connect();
    connected = true;
    if (!existsSync(marker)) {
      await client.db("admin").command({
        grantRolesToUser: "voiceguard",
        roles: [{ role: "readWrite", db: "voiceguard" }],
      });
      writeFileSync(marker, "2");
    }
    const db = client.db("voiceguard");
    const secret = await prepare(db, folder);
    return { db, secret, close };
  } catch (error) {
    await close();
    throw error;
  }
}
// A configured URI always wins. Never fall back to a different database after a connection error.
async function connect(folder, uri, key) {
  if (!uri?.trim()) return startMongo(folder);
  let client;
  try {
    client = new MongoClient(uri.trim(), {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 16,
      maxConnecting: 4,
    });
    await client.connect();
    const db = client.db(client.options.dbName || "voiceguard");
    const secret = await prepare(db, folder, { external: true, key });
    return { db, secret, close: () => client.close() };
  } catch (error) {
    await client?.close();
    if (error.code === "FAMILY_KEY") throw error;
    throw Error(
      "Could not open MongoDB. Check MONGO_URI, network access and database permissions in backend/.env.",
    );
  }
}
module.exports = { startMongo, connect };
