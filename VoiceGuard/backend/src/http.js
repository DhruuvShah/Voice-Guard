const { z } = require("zod");
const { MulterError } = require("multer");

const failure = (status, message) =>
  Object.assign(Error(message), { status, publicMessage: true });
const id = (value) => z.coerce.number().int().positive().parse(value);
const MAX_FILE = 50_000_000;

function guard() {
  const attempts = new Map();
  const hosted = process.env.VERCEL === "1";
  const domains = [
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
  ].filter(Boolean);
  return (req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    });
    const host = req.get("host") || "";
    const allowed = hosted
      ? domains.includes(host)
      : /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
    if (!allowed)
      throw failure(400, "Invalid host.");
    if (["GET", "HEAD"].includes(req.method)) return next();
    if (
      req.get("x-voiceguard") !== "1" ||
      (req.get("origin") && req.get("origin") !== (hosted ? "https://" : "http://") + host)
    )
      throw failure(403, "Open VoiceGuard directly and retry.");
    const size = Number(
      req.get("content-length") ?? (req.method === "DELETE" ? 0 : NaN),
    );
    const limit = req.path === "/api/analyses" ? MAX_FILE + 16384 : 16384;
    if (!Number.isSafeInteger(size) || size < 0 || size > limit)
      throw failure(413, "Request too large or missing size.");
    if (/^\/api\/(login|register|families\/join)\/?$/i.test(req.path)) {
      const now = Date.now();
      const client = (hosted && req.get("x-vercel-forwarded-for")) || req.ip;
      for (const [ip, list] of attempts) {
        if (list.at(-1) <= now - 60000) attempts.delete(ip);
      }
      const recent = (attempts.get(client) || []).filter((t) => t > now - 60000);
      if (recent.length >= 30)
        throw failure(429, "Please wait one minute and try again.");
      attempts.set(client, [...recent, now]);
    }
    next();
  };
}

function errors(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof z.ZodError) {
    const field = String(error.issues[0]?.path[0] || "input").replaceAll(
      "_",
      " ",
    );
    return res
      .status(422)
      .json({ detail: "Check the " + field + " and try again." });
  }
  if (error instanceof MulterError || error.type === "entity.parse.failed")
    return res
      .status(400)
      .json({ detail: "Check the file or request format." });
  if (error.code === 11000)
    return res.status(409).json({ detail: "That record already exists." });
  const status = error.status >= 400 && error.status < 600 ? error.status : 500;
  res.status(status).json({
    detail: error.publicMessage
      ? error.message
      : "VoiceGuard could not complete that request.",
  });
}
module.exports = { guard, errors, MAX_FILE, failure, id };
