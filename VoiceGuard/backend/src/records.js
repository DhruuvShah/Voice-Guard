const { win32 } = require("node:path");
const multer = require("multer");
const { z } = require("zod");
const { nextId, created } = require("./storage");
const { failure, id, MAX_FILE } = require("./http");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE + 1, files: 1, fields: 0 },
}).single("file");
const incident = z.object({
  incident_date: z.iso.date(),
  description: z.string().trim().min(5).max(1200),
  category: z.enum([
    "Family emergency",
    "Bank or UPI",
    "Impersonation",
    "Other",
  ]),
  amount: z
    .union([z.string(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/))
    .nullish(),
  anonymous: z.boolean().default(false),
});

function paise(amount) {
  if (amount == null) return null;
  const [rupees, fraction = ""] = amount.split(".");
  return Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
}
// Keep historical human results under one filter without rewriting stored scans.
const label = (value) => (value === "Likely real" ? "Likely human" : value);
function publicRecord({ _id, user_id, ...fields }) {
  if (fields.verdict) fields.verdict = label(fields.verdict);
  return { id: _id, ...fields };
}
async function counts(collection, user_id, field) {
  const values = await collection
    .aggregate([
      { $match: { user_id } },
      { $group: { _id: "$" + field, total: { $sum: 1 } } },
    ])
    .toArray();
  const totals = Object.create(null);
  for (const { _id, total } of values) {
    const key = field === "verdict" ? label(_id) : _id;
    totals[key] = (totals[key] ?? 0) + total;
  }
  return totals;
}

function records(api, db, worker) {
  const scans = db.collection("analyses");
  const reports = db.collection("incidents");
  for (const collection of [scans, reports]) {
    api.get("/" + collection.collectionName, async (req, res) => {
      const items = await collection
        .find({ user_id: req.user._id })
        .sort({ _id: -1 })
        .toArray();
      res.json(items.map(publicRecord));
    });
  }
  api.post("/analyses", upload, async (req, res) => {
    const filename = win32.basename(req.file?.originalname || "");
    if (!filename || filename.length > 255 || req.file.size > MAX_FILE)
      throw failure(400, "Choose a recording up to 50 MB with a short name.");
    const result = await worker.analyze(filename, req.file.buffer);
    const row = {
      _id: await nextId(db),
      user_id: req.user._id,
      created: created(),
      filename,
      ...result,
    };
    await scans.insertOne(row);
    res.status(201).json(publicRecord(row));
  });
  api.delete("/analyses/:id", async (req, res) => {
    const result = await scans.deleteOne({
      _id: id(req.params.id),
      user_id: req.user._id,
    });
    if (!result.deletedCount) throw failure(404, "Recording not found.");
    res.json({ ok: true });
  });
  api.post("/incidents", async (req, res) => {
    const {
      incident_date: date,
      description,
      category,
      amount,
      anonymous,
    } = incident.parse(req.body);
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    if (date > today) throw failure(400, "Choose today or a past date.");
    const _id = await nextId(db);
    await reports.insertOne({
      _id,
      user_id: anonymous ? null : req.user._id,
      created: created(),
      date,
      description,
      category,
      paise: paise(amount),
      status: "Recorded",
    });
    res.status(201).json({ id: _id, anonymous });
  });
  api.get("/reports", async (req, res) => {
    const user_id = req.user._id;
    const families = db.collection("families");
    const [
      verdicts,
      cases,
      means,
      groups,
      active,
      familyTotal,
      analyses,
      incidents,
    ] = await Promise.all([
      counts(scans, user_id, "verdict"),
      counts(reports, user_id, "category"),
      reports
        .aggregate([
          { $match: { user_id } },
          { $group: { _id: null, mean: { $avg: "$paise" } } },
        ])
        .toArray(),
      families.countDocuments({ members: user_id }),
      db
        .collection("sessions")
        .distinct("user_id", { expires: { $gt: new Date() } }),
      families.countDocuments(),
      scans.countDocuments(),
      reports.countDocuments(),
    ]);
    res.json({
      verdicts,
      cases,
      average_paise: means[0]?.mean ?? null,
      groups,
      device: {
        active_users: active.length,
        families: familyTotal,
        analyses,
        incidents,
      },
    });
  });
}
module.exports = { records };
