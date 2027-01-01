const { join } = require("node:path");
const express = require("express");
const { root } = require("./storage");
const { guard, errors, failure } = require("./http");
const { accounts } = require("./accounts");
const { families } = require("./families");
const { records } = require("./records");

function application({ db, secret }, worker) {
  const app = express();
  const api = express.Router();
  const dist = join(root, "frontend/dist");
  app.disable("x-powered-by");
  app.use(guard(), express.json({ limit: "16kb" }));
  api.get("/health", async (req, res) => {
    try {
      await db.command({ ping: 1 }, { timeoutMS: 3000 });
      res.json({ ready: true, database: "connected" });
    } catch {
      res.status(503).json({ ready: false, database: "unavailable" });
    }
  });
  accounts(api, db);
  families(api, db, secret);
  records(api, db, worker);
  api.use(() => {
    throw failure(404, "Unknown endpoint.");
  });
  app.use("/api", api);
  app.use("/demo", express.static(join(root, "demo"), { fallthrough: false }));
  app.use(
    "/assets",
    express.static(join(dist, "assets"), { fallthrough: false }),
  );
  app.get("/{*path}", (req, res) => res.sendFile(join(dist, "index.html")));
  app.use(errors);
  return app;
}
module.exports = { application };
