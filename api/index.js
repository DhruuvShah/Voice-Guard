const { join } = require("node:path");

let ready;

async function boot() {
  const { application } = require("../VoiceGuard/backend/src/app");
  const { connect } = require("../VoiceGuard/backend/src/mongo");
  const { detector } = require("../VoiceGuard/backend/src/detector");
  const { MONGO_URI, FAMILY_KEY } = process.env;
  if (!MONGO_URI?.trim() || !FAMILY_KEY)
    throw Error("Missing production configuration");
  const database = await connect("/tmp", MONGO_URI, FAMILY_KEY);
  return application(database, detector(join(process.cwd(), "runtime/bin/python3.12")));
}

// Cache the connection and worker per instance. Allow retry after a cold-start failure.
module.exports = async (req, res) => {
  // A new visitor has no session to restore. Avoid opening MongoDB for the login screen.
  if (req.method === "GET" && req.url === "/api/me" &&
      !/(?:^|;\s*)vg_session=[^;]+/.test(req.headers.cookie || "")) {
    res.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ detail: "Please sign in again." }));
  }
  ready ??= boot().catch((error) => {
    ready = undefined;
    console.error("VoiceGuard startup failed", error.code ?? error.name);
    return null;
  });
  const app = await ready;
  if (app) return app(req, res);
  res.writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ ready: false, detail: "The database is unavailable. Try again shortly." }));
};
