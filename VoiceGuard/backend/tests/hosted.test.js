const express = require("express");
const request = require("supertest");
const { guard, errors } = require("../src/http");

function setup() {
  const env = { ...process.env };
  process.env.VERCEL = "1";
  process.env.VERCEL_PROJECT_PRODUCTION_URL = "voiceguard.example";
  const app = express();
  app.use(guard());
  process.env = env;
  app.post("/api/login", (req, res) => res.sendStatus(204));
  app.use(errors);
  return request(app);
}

function login(origin, host = "voiceguard.example") {
  return setup()
    .post("/api/login")
    .set({ origin, host, "x-voiceguard": "1" })
    .send({});
}

test("accepts the production HTTPS origin", async () => {
  await login("https://voiceguard.example").expect(204);
});

test("rejects HTTP and unrelated origins on hosted writes", async () => {
  await login("http://voiceguard.example").expect(403);
  await login("https://unrelated.example").expect(403);
  await login("https://unrelated.example", "unrelated.example").expect(400);
});
