// Measures the garment being simulated on the GPU, from the page's console (development
// build: `window.__couture` is the viewer). Paste this file, then: await coutureProbe()
//
//  - ms: GPU time per simulated frame (1/60 s), over `frames` frames submitted at once;
//  - strain: elongation of the mesh edges against the flat pattern (%), as tools/sim-bench/metrics.ts;
//  - top: mean height of the highest 5 % of the vertices (m): a garment sliding off comes down.
//
// The numbers are the GPU solver's own: compare them with `npm run bench -- --full` (same
// mesh and settings on the CPU solver) to check that both solvers agree.
window.coutureProbe = async function coutureProbe(frames = 120) {
  const viewer = window.__couture;
  const gpu = viewer?.garment?.gpu;
  if (!gpu) return { error: "no garment on the GPU" };
  const { solver } = gpu;
  const m = solver.m;
  const device = solver.device;
  await device.queue.onSubmittedWorkDone();
  const t0 = performance.now();
  // The body holds its current pose.
  solver.simulate(frames, 1 / 60, undefined, (_t, out) => viewer.animator.sample(viewer.clock, out));
  await device.queue.onSubmittedWorkDone();
  const ms = (performance.now() - t0) / frames;
  let pos = null;
  while (!pos) pos = await (solver.readPositions() ?? new Promise((r) => setTimeout(() => r(null), 20)));
  const n = m.edgeRest.length;
  const e = new Float64Array(n);
  let sum = 0, len = 0, rest = 0;
  for (let c = 0; c < n; c++) {
    const a = 3 * m.edges[2 * c], b = 3 * m.edges[2 * c + 1];
    const l = Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]);
    e[c] = l / m.edgeRest[c] - 1;
    sum += Math.max(0, e[c]);
    len += l;
    rest += m.edgeRest[c];
  }
  e.sort();
  const q = (f) => +(100 * e[Math.min(n - 1, Math.floor(f * n))]).toFixed(2);
  const ys = Array.from({ length: m.vertexCount }, (_, i) => pos[3 * i + 1]).sort((a, b) => b - a);
  const k = Math.max(1, Math.round(0.05 * ys.length));
  let finite = true;
  for (const x of pos) if (!Number.isFinite(x)) finite = false;
  return {
    vertices: m.vertexCount,
    substeps: m.params.substeps,
    sweeps: [m.params.stretchSweeps, m.params.bendSweeps],
    colours: { edges: m.edgeColors.length, bending: m.bendColors.length, seams: m.seamColors.length },
    bands: m.bands.rest.length,
    ms: +ms.toFixed(2),
    strain: { mean: +((100 * sum) / n).toFixed(2), p95: q(0.95), p99: q(0.99), max: q(1), total: +(100 * (len / rest - 1)).toFixed(2) },
    top: +(ys.slice(0, k).reduce((s, y) => s + y, 0) / k).toFixed(4),
    time: +solver.time.toFixed(2),
    finite,
  };
};

// The cost of the GPU solver over the app's garments, in one call: await coutureBench()
// (`npm run bench:gpu` does it in a Chrome of its own and records the result: gpu.mjs).
//
// Each garment (a style of lib/pattern/garments.ts, in a cut) is put on through the picker,
// draped to rest, then walked and run; in each state, the GPU time per simulated frame (ms: the
// median of `batches` batches of `frames` frames submitted at once) —
//
//  - rest, walk: as the app simulates them, and without the self-collision passes (`NoSelf`:
//    what they cost is the difference);
//  - run: as the app does it, in motion mode (lib/sim/tether.ts: the cloth held by its tethers,
//    no self-collision), and `runWhole`, the whole simulation the mode replaces.
//
// The page's own frame loop is stopped meanwhile (the bench drives the solver, so that a hidden
// or throttled page measures the same), then started again, the mannequin standing; the garment
// worn at the start is put back if it is one of the catalogue.
window.coutureBench = async function coutureBench({ garments = ["tshirt", "dress", "cape"], cut = "homme", frames = 10, batches = 7, kernels = false, log = console.log } = {}) {
  const v = window.__couture;
  if (!v?.gpuDevice) return { error: "no WebGPU device: the app simulates on the CPU here" };
  const DT = 1 / 60;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (test, what, timeout = 60_000) => {
    const t0 = performance.now();
    for (;;) {
      const found = test();
      if (found) return found;
      if (performance.now() - t0 > timeout) throw new Error(`timed out waiting for ${what}`);
      await sleep(50);
    }
  };
  const idle = () => v.gpuDevice.queue.onSubmittedWorkDone();
  const button = (root, text) => [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
  const picker = () => document.getElementById("garment-picker-title")?.closest("[role=region]");
  const openPicker = async () => {
    if (picker()) return picker();
    [...document.querySelectorAll("[role=tab]")].find((t) => t.textContent.trim() === "Patron")?.click();
    (await until(() => button(document, "Changer"), "the Patron tab")).click();
    return until(picker, "the garment picker");
  };
  // A catalogue card, by its picture (public/garments/<style>-<cut>.webp).
  const card = (region, style, c) =>
    [...region.querySelectorAll("li > button")].find((b) => {
      const img = b.querySelector("img");
      return img && decodeURIComponent(`${img.getAttribute("src")} ${img.getAttribute("srcset")}`).includes(`/garments/${style}-${c}.`);
    });
  const closePicker = () => picker()?.querySelector('button[aria-label="Revenir à l\'atelier"]')?.click();

  /** Puts a garment on (sewn again if it is the one worn) and returns its GPU simulation, not yet draped. */
  const wear = async (style, c) => {
    const before = v.garment?.gpu;
    const region = await openPicker();
    const cuts = region.querySelector('[role=group][aria-label="Coupe"]');
    const wanted = cuts && [...cuts.querySelectorAll("button")].find((b) => b.textContent.trim().toLowerCase() === c);
    if (wanted && wanted.getAttribute("aria-pressed") !== "true") wanted.click();
    const target = await until(() => card(picker(), style, c), `the card of ${style} (${c})`, 10_000);
    if (target.getAttribute("aria-pressed") === "true") {
      closePicker();
      (await until(() => document.querySelector('button[title^="Recommencer la couture"]:not(:disabled)'), "the sewing button")).click();
    } else target.click();
    return (await until(() => v.garment?.gpu && v.garment.gpu !== before && v.garment, `${style} to be prepared`, 120_000)).gpu;
  };
  /** The app's own stepping (GarmentViewer.stepGpuGarment), as fast as the GPU goes. */
  const step = async (gpu) => {
    if (v.garment?.gpu !== gpu) throw new Error("the garment was changed during the bench");
    v.stepGpuGarment(gpu, 34);
    await idle();
  };
  const advance = async (gpu, seconds) => {
    for (const end = gpu.solver.time + seconds; gpu.solver.time < end; ) await step(gpu);
  };
  /** GPU time per simulated frame (ms), the body moving as the viewer's animator says. */
  const cost = async (gpu, { self = true, tethered } = {}) => {
    const { solver } = gpu;
    const params = solver.m.params, every = params.selfInterval;
    const times = [];
    try {
      if (!self) params.selfInterval = 0; // no pass falls on a substep (GpuClothSolver encodeFrame)
      for (let b = 0; b < batches; b++) {
        await idle();
        const t0 = v.clock;
        solver.tethered = tethered ?? v.animator.running(t0);
        const start = performance.now();
        solver.simulate(frames, DT, undefined, (t, out) => v.animator.sample(t0 + t, out));
        await idle();
        times.push((performance.now() - start) / frames);
        v.clock += frames * DT;
      }
    } finally {
      params.selfInterval = every;
    }
    times.sort((a, b) => a - b);
    return +times[times.length >> 1].toFixed(2);
  };

  /**
   * What each self-collision kernel costs at rest (ms per frame): the kernels are added one by
   * one, in the order they run (GpuClothSolver selfKernels), and each is charged what it adds.
   * The cloth is simulated without its self-collisions meanwhile: the measures that follow
   * are not those of the app.
   */
  const perKernel = async (gpu, bare) => {
    const { solver } = gpu, out = [];
    let before = bare;
    try {
      for (const list of ["frame", "pass"])
        for (let k = 1; k <= solver.selfKernels[list].length; k++) {
          solver.selfLimit = { frame: list === "frame" ? k : Infinity, pass: list === "frame" ? 0 : k };
          const ms = await cost(gpu);
          out.push({ kernel: `${list}: ${solver.selfKernels[list][k - 1]}`, ms: +(ms - before).toFixed(2) });
          before = ms;
        }
    } finally {
      solver.selfLimit = { frame: Infinity, pass: Infinity };
    }
    return out;
  };

  const shown = picker() ?? (await openPicker());
  const start = [...shown.querySelectorAll('li > button[aria-pressed="true"] img')].map((img) => /\/garments\/([\w]+)-(\w+)\./.exec(decodeURIComponent(`${img.getAttribute("src")}`)))[0];
  closePicker();
  const cadence = v.cadence;
  const rows = [];
  /** The garment left on the mannequin. */
  let worn = null;
  v.renderer.setAnimationLoop(null);
  try {
    for (const style of garments) {
      v.setWalking(false);
      const gpu = await wear(style, cut);
      const { solver } = gpu, p = solver.m.params;
      const t0 = performance.now();
      while (!gpu.done) await step(gpu);
      const row = { garment: `${style}-${cut}`, vertices: solver.m.vertexCount, substeps: p.substeps, selfInterval: p.selfInterval, drape: { simulated: +solver.time.toFixed(2), seconds: +((performance.now() - t0) / 1000).toFixed(1) } };
      // At rest the garment is fastened to the skeleton for the run (tethers worked out in the worker).
      // (Asked for by the step that finds the garment at rest; again if that one could not read the positions.)
      for (let tries = 0; tries < 3 && !solver.bound; tries++) await until(() => solver.bound, "the tethers", 4_000).catch(() => step(gpu));
      row.bound = solver.bound;
      row.rest = await cost(gpu);
      row.restNoSelf = await cost(gpu, { self: false });
      if (kernels) row.kernels = await perKernel(gpu, row.restNoSelf);
      const strain = await window.coutureProbe(1);
      row.strain = strain.strain;
      v.setCadence(110);
      v.setWalking(true);
      await advance(gpu, 4);
      row.walk = await cost(gpu);
      row.walkNoSelf = await cost(gpu, { self: false });
      v.setCadence(170);
      await advance(gpu, 3);
      row.run = await cost(gpu);
      row.runWhole = await cost(gpu, { tethered: false });
      row.finite = (await window.coutureProbe(1)).finite;
      rows.push(row);
      worn = row.garment;
      log(JSON.stringify(row));
    }
  } finally {
    v.setWalking(false);
    v.setCadence(cadence);
    if (start) worn = await wear(start[1], start[2]).then(() => `${start[1]}-${start[2]}`, () => worn);
    v.lastFrameTime = performance.now();
    v.renderer.setAnimationLoop((time) => v.frame(time));
  }
  const adapter = (await navigator.gpu?.requestAdapter())?.info;
  return { adapter: adapter && { vendor: adapter.vendor, architecture: adapter.architecture, device: adapter.device, description: adapter.description }, frames, batches, worn, rows };
};
