const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { join } = require("node:path");
const { root, python } = require("./storage");
const { failure } = require("./http");

// Keep the large models warm. Each job has one response and a bounded lifetime.
function detector(executable = python) {
  let worker, job;
  const failed = () =>
    failure(
      503,
      "Detector unavailable. Please try again shortly.",
    );
  function finish(error, value) {
    if (!job) return;
    clearTimeout(job.timeout);
    if (error) job.reject(error);
    else job.resolve(value);
    job = null;
  }
  function stop() {
    const current = worker;
    worker = null;
    current?.kill();
    finish(failed());
  }
  function start() {
    const child = spawn(executable, ["-B", join(root, "backend/worker.py")], {
      windowsHide: true,
      stdio: ["pipe", "pipe", process.env.VERCEL ? "inherit" : "ignore"],
      env: process.env.VERCEL
        ? { VOICEGUARD_HOSTED: "1", OPENBLAS_NUM_THREADS: "1", HOME: "/tmp" }
        : process.env,
    });
    worker = child;
    const lost = () => {
      if (worker === child) stop();
    };
    child.on("error", (error) => {
      if (process.env.VERCEL) console.error("Worker failed to start", error.code);
      lost();
    }).on("exit", lost);
    child.stdin.on("error", lost);
    child.stdout.on("error", lost);
    createInterface({ input: child.stdout }).on("line", (line) => {
      if (worker !== child) return;
      try {
        const { result, error } = JSON.parse(line);
        if (error) finish(failure(400, error));
        else if (result) finish(null, result);
        else stop();
      } catch {
        stop();
      }
    });
  }
  async function analyze(name, data) {
    if (job)
      throw failure(429, "A clip is already being checked. Try again shortly.");
    if (!worker) start();
    return new Promise((resolve, reject) => {
      job = { resolve, reject, timeout: setTimeout(stop, 150000) };
      worker.stdin.write(JSON.stringify([name, data.length]) + "\n");
      worker.stdin.write(data);
    });
  }
  return { analyze, stop };
}
module.exports = { detector };
