// The GPU solver's cost over the app's garments, in one command (the CPU bench's counterpart:
// run.ts): opens the app in a Chrome of its own, runs gpu-probe.js's coutureBench() there and
// records what it measured with the bench's results. See README.md.
//
//   npm run dev                                    (the app, in another terminal)
//   npm run bench:gpu -- [--label name] [--compare name] [--garments tshirt,dress,cape] [--cut homme]
//                        [--url http://localhost:3000/workshop] [--headed] [--kernels]
//
// No dependency: Chrome is driven through its DevTools protocol (CHROME=/path/to/chrome
// overrides the browser). --headed shows the window, for a Chrome that has no WebGPU headless.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(here, "results");
const url = option("url") ?? "http://localhost:3000/workshop"; // the workshop: the landing page is at the root
const garments = (option("garments") ?? "tshirt,dress,cape").split(",");
const cut = option("cut") ?? "homme";

if (!(await fetch(url).then((r) => r.ok, () => false))) {
  console.error(`The app does not answer at ${url}: start it with "npm run dev" (development build: the probe reads window.__couture).`);
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), "sim-bench-chrome-"));
const chrome = spawn(
  process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  [
    ...(flag("headed") ? [] : ["--headless=new"]),
    "--remote-debugging-port=0",
    // The probe finds the buttons by their French names: a guest's page speaks the browser's language.
    "--lang=fr-FR",
    "--accept-lang=fr-FR,fr",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1500,900",
    "--enable-unsafe-webgpu",
    "--enable-gpu",
    "--use-angle=metal",
    "--ignore-gpu-blocklist",
    // A window behind others keeps its timers.
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    url,
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
const quit = () => {
  chrome.kill();
  // (Chrome may still be writing its profile.)
  setTimeout(() => rmSync(profile, { recursive: true, force: true, maxRetries: 5 }), 500).unref();
};
process.on("exit", () => chrome.kill());

/** A DevTools session with the app's page: evaluate(expression) runs it there and awaits what it returns. */
async function connect() {
  const port = await new Promise((resolve, reject) => {
    let err = "";
    chrome.stderr.on("data", (d) => {
      const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec((err += d));
      if (m) resolve(m[1]);
    });
    chrome.on("exit", () => reject(new Error(`Chrome did not start:\n${err}`)));
    setTimeout(() => reject(new Error("Chrome did not open its DevTools port")), 30_000).unref();
  });
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    page = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json(), () => [])).find((t) => t.type === "page" && t.url.startsWith(url));
    if (!page) await new Promise((r) => setTimeout(r, 100));
  }
  if (!page) throw new Error("Chrome did not open the app's page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("no DevTools connection to the page"));
  });
  const pending = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.args[0]?.value?.startsWith?.("{")) progress(JSON.parse(msg.params.args[0].value));
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      pending.set(++lastId, resolve);
      socket.send(JSON.stringify({ id: lastId, method, params }));
    });
  await send("Runtime.enable");
  return async (expression) => {
    const { result, error } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (error || result.exceptionDetails) throw new Error(error?.message ?? result.exceptionDetails.exception?.description?.split("\n")[0] ?? result.exceptionDetails.text);
    return result.result.value;
  };
}

const COLUMNS = [
  ["rest", "rest"],
  ["restNoSelf", "… no self-coll."],
  ["walk", "walk"],
  ["walkNoSelf", "… no self-coll."],
  ["run", "run (motion mode)"],
  ["runWhole", "run, whole sim."],
];
const previous = option("compare") && join(resultsDir, `gpu-${option("compare")}.json`);
const baseline = previous && existsSync(previous) ? JSON.parse(readFileSync(previous, "utf8")) : null;
if (previous && !baseline) console.warn(`No GPU results named "${option("compare")}" to compare with.`);
/** A garment's line, as soon as it is measured. */
function progress(row) {
  if (!row.garment) return;
  const was = baseline?.rows.find((r) => r.garment === row.garment);
  console.log(`\n${row.garment}   ${row.vertices} vertices, ${row.substeps} substeps, draped in ${row.drape.simulated} s simulated (${row.drape.seconds} s)${row.bound ? "" : "   !! not fastened: the run is not in motion mode !!"}${row.finite ? "" : "   !! NaN !!"}`);
  for (const [key, label] of COLUMNS) console.log(`  ${label.padEnd(18)} ${row[key].toFixed(1).padStart(6)} ms/frame${was && was[key] !== row[key] ? `   (was ${was[key].toFixed(1)})` : ""}`);
  const share = (all, bare) => `${Math.round((100 * (all - bare)) / all)} %`;
  for (const k of row.kernels ?? []) console.log(`    ${k.kernel.padEnd(24)} ${k.ms.toFixed(2).padStart(6)} ms/frame`);
  console.log(`  self-collision: ${share(row.rest, row.restNoSelf)} of the cost at rest, ${share(row.walk, row.walkNoSelf)} walking; strain mean ${row.strain.mean} %, p99 ${row.strain.p99} %`);
}

try {
  const evaluate = await connect();
  // The mannequin dressed and its first garment at rest. (A development page may reload while
  // it compiles: the wait starts again in the new page.)
  const ready = `new Promise((resolve, reject) => {
    const t0 = performance.now();
    (function wait() {
      const v = window.__couture;
      if (v?.garment && (!v.garment.gpu || v.garment.gpu.done)) resolve();
      else if (performance.now() - t0 > 120000) reject(new Error("the app did not dress its mannequin"));
      else setTimeout(wait, 200);
    })();
  })`;
  for (let tries = 0; ; tries++) {
    try {
      await evaluate(ready);
      break;
    } catch (e) {
      if (tries === 5 || !/context|navigat/i.test(e.message)) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  await evaluate(readFileSync(join(here, "gpu-probe.js"), "utf8"));
  console.log(`GPU solver, ${garments.join(", ")} (${cut}): 1/60 s frames, 16.7 ms each in real time, rendering included.`);
  const result = await evaluate(`coutureBench(${JSON.stringify({ garments, cut, kernels: flag("kernels") })})`);
  if (result.error) throw new Error(result.error);
  console.log(`\nGPU: ${[result.adapter?.vendor, result.adapter?.architecture, result.adapter?.device, result.adapter?.description].filter(Boolean).join(" ") || "unknown"}; median of ${result.batches} batches of ${result.frames} frames.`);
  const label = option("label");
  if (label) {
    mkdirSync(resultsDir, { recursive: true });
    // Merge into an existing file, so that --garments refreshes a part of it.
    const file = join(resultsDir, `gpu-${label}.json`);
    const kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).rows.filter((p) => !result.rows.some((r) => r.garment === p.garment)) : [];
    writeFileSync(file, JSON.stringify({ ...result, date: new Date().toISOString().slice(0, 10), rows: [...kept, ...result.rows] }, null, 1));
    console.log(`Saved to tools/sim-bench/results/gpu-${label}.json`);
  }
} catch (e) {
  console.error(`\n${e.message}`);
  process.exitCode = 1;
} finally {
  quit();
}
