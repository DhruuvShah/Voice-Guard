const { randomBytes } = require("node:crypto");
const { hash, verify } = require("@node-rs/argon2");
const { z } = require("zod");
const { nextId, created, digest } = require("./storage");
const { failure } = require("./http");

const password = z.string().min(8).max(128);
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password,
});
const profile = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z
    .string()
    .regex(/^(?:\+?[0-9]{7,15})?$/)
    .default(""),
});
const lifetime = 8 * 3600 * 1000;
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.VERCEL === "1",
  path: "/",
};
const sessionId = (req) =>
  digest(req.get("cookie")?.match(/(?:^|;\s*)vg_session=([^;]+)/)?.[1] ?? "");
const account = ({ _id, name, email, phone }) => ({
  id: _id,
  name,
  email,
  phone,
});

async function check(user, input) {
  if (!user || !(await verify(user.password_hash, input)))
    throw failure(401, "Check your email and password.");
}

function accounts(api, db) {
  const users = db.collection("users");
  const sessions = db.collection("sessions");
  async function signIn(req, res, user) {
    const token = randomBytes(32).toString("base64url");
    if (req.get("cookie")?.includes("vg_session="))
      await sessions.deleteOne({ _id: sessionId(req) });
    await sessions.insertOne({
      _id: digest(token),
      user_id: user._id,
      expires: new Date(Date.now() + lifetime),
      created: created(),
    });
    res
      .cookie("vg_session", token, { ...cookie, maxAge: lifetime })
      .json(account(user));
  }
  api.post("/register", async (req, res) => {
    const { email, password, ...details } = credentials
      .extend(profile.shape)
      .parse(req.body);
    const user = {
      _id: await nextId(db),
      ...details,
      email,
      password_hash: await hash(password),
      created: created(),
    };
    try {
      await users.insertOne(user);
    } catch (e) {
      if (e.code === 11000)
        throw failure(409, "An account with this email already exists.");
      throw e;
    }
    await signIn(req, res.status(201), user);
  });
  api.post("/login", async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = await users.findOne({ email });
    await check(user, password);
    await signIn(req, res, user);
  });
  api.post("/logout", async (req, res) => {
    await sessions.deleteOne({ _id: sessionId(req) });
    res.clearCookie("vg_session", cookie).json({ ok: true });
  });

  // The TTL index is asynchronous, so authorization always checks expiry directly.
  api.use(async (req, res, next) => {
    // Resolve the session and its current account in one database round trip.
    req.user = await sessions.aggregate([
      { $match: { _id: sessionId(req), expires: { $gt: new Date() } } },
      { $lookup: { from: "users", localField: "user_id", foreignField: "_id", as: "user" } },
      { $unwind: "$user" },
      { $replaceWith: "$user" },
    ]).next();
    if (!req.user) throw failure(401, "Please sign in again.");
    next();
  });
  api.get("/me", (req, res) => res.json(account(req.user)));
  api.patch("/me", async (req, res) => {
    const changes = profile.parse(req.body);
    await users.updateOne({ _id: req.user._id }, { $set: changes });
    res.json(account({ ...req.user, ...changes }));
  });
  api.put("/me/password", async (req, res) => {
    const { current, replacement } = z
      .object({ current: password, replacement: password })
      .parse(req.body);
    await check(req.user, current);
    const user = req.user;
    const saved = await users.updateOne(
      { _id: user._id, password_hash: user.password_hash },
      { $set: { password_hash: await hash(replacement) } },
    );
    if (!saved.matchedCount)
      throw failure(409, "Password already changed. Sign in again.");
    await sessions.deleteMany({ user_id: user._id });
    await signIn(req, res, user);
  });
}
module.exports = { accounts };
