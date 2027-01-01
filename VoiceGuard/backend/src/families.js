const { randomBytes } = require("node:crypto");
const { z } = require("zod");
const { created, nextId, digest } = require("./storage");
const { failure, id } = require("./http");

const phrase = z.object({ word: z.string().trim().min(4).max(50) });
const invitation = z.object({
  code: z
    .string()
    .regex(/^[\da-f]{12}$/i)
    .toLowerCase(),
});

function families(api, db, secret) {
  const groups = db.collection("families");
  async function group(req, owner = false) {
    const item = await groups.findOne({
      _id: id(req.params.group),
      members: req.user._id,
    });
    if (!item) throw failure(404, "Family not found.");
    if (owner && item.owner_id !== req.user._id)
      throw failure(403, "Only the family owner can do this.");
    return item;
  }

  api.get("/families", async (req, res) => {
    const list = await groups
      .aggregate([
        { $match: { members: req.user._id } },
        { $sort: { _id: -1 } },
        {
          $lookup: {
            from: "users",
            localField: "members",
            foreignField: "_id",
            as: "members",
            pipeline: [
              { $sort: { _id: 1 } },
              { $project: { id: "$_id", _id: 0, name: 1 } },
            ],
          },
        },
        {
          $project: {
            id: "$_id",
            _id: 0,
            name: 1,
            owner: "$owner_id",
            members: 1,
            changed: 1,
          },
        },
      ])
      .toArray();
    res.json(list);
  });
  api.post("/families", async (req, res) => {
    const { name, word } = phrase
      .extend({ name: z.string().trim().min(1).max(50) })
      .parse(req.body);
    const owner = req.user._id;
    const _id = await nextId(db);
    await groups.insertOne({
      _id,
      name,
      owner_id: owner,
      members: [owner],
      encrypted_word: secret.seal(word),
      created: created(),
      changed: created(),
    });
    res.status(201).json({ id: _id });
  });
  api.post("/families/:group/invite", async (req, res) => {
    const { _id } = await group(req, true);
    const code = randomBytes(6).toString("hex");
    await groups.updateOne(
      { _id },
      {
        $set: {
          invite: {
            digest: digest(code),
            expires: new Date(Date.now() + 900000),
          },
        },
      },
    );
    res.json({ code });
  });
  api.post("/families/join", async (req, res) => {
    const { code } = invitation.parse(req.body);
    const filter = {
      "invite.digest": digest(code),
      "invite.expires": { $gt: new Date() },
    };
    // Consuming an invitation and adding its member is one atomic document update.
    const joined = await groups.findOneAndUpdate(
      { ...filter, members: { $ne: req.user._id } },
      { $unset: { invite: "" }, $addToSet: { members: req.user._id } },
      { projection: { _id: 1 } },
    );
    if (!joined) {
      if (await groups.findOne({ ...filter, members: req.user._id }))
        throw failure(409, "You already belong to this family.");
      throw failure(400, "This invitation is invalid or expired.");
    }
    res.json({ id: joined._id });
  });
  api.post("/families/:group/reveal", async (req, res) => {
    const item = await group(req);
    res.json({ word: secret.open(item.encrypted_word) });
  });
  api.put("/families/:group/word", async (req, res) => {
    const { _id } = await group(req, true);
    const { word } = phrase.parse(req.body);
    await groups.updateOne(
      { _id },
      { $set: { encrypted_word: secret.seal(word), changed: created() } },
    );
    res.json({ ok: true });
  });
  api.delete("/families/:group/members/:member", async (req, res) => {
    const member = id(req.params.member);
    const { _id, owner_id } = await group(req, member !== req.user._id);
    if (member === owner_id)
      throw failure(400, "The owner must stay in the family.");
    const result = await groups.updateOne(
      { _id, members: member },
      { $pull: { members: member }, $unset: { invite: "" } },
    );
    if (!result.matchedCount) throw failure(404, "Member not found.");
    res.json({ ok: true });
  });
}
module.exports = { families };
