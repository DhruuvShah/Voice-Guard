const { join } = require("node:path");
require("dotenv").config({ path: join(__dirname, "../.env"), quiet: true });
const { homedir } = require("node:os");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { application } = require("./app");
const { connect } = require("./mongo");
const { detector } = require("./detector");

async function main() {
  const folder =
    process.env.VOICEGUARD_DATA ||
    join(process.env.LOCALAPPDATA || homedir(), "VoiceGuard");
  const database = await connect(
    folder,
    process.env.MONGO_URI,
    process.env.FAMILY_KEY,
  );
  const worker = detector();
  const server = createServer(application(database, worker));
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    worker.stop();
    server.close();
    server.closeAllConnections();
    await database.close();
  }
  try {
    const port = Number(process.env.VOICEGUARD_PORT || 8765);
    await once(server.listen(port, "127.0.0.1"), "listening");
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
    console.log("http://127.0.0.1:" + server.address().port);
  } catch (error) {
    await shutdown();
    throw error;
  }
}
main().catch((error) => {
  console.error("VoiceGuard startup failed.", error.message);
  process.exitCode = 1;
});
