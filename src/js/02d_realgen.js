// ===== 02d_realgen.js =====
// ---------- background sculpting: Web Workers + IndexedDB cache ----------
// Sculpting a realistic fighter takes 1-2 s of pure math. Doing that on the main thread froze the game for
// ~12 s at launch. Now the math runs in worker threads, and the finished meshes are saved in IndexedDB so
// every later launch loads them in a fraction of a second.
const RealGen = (() => {
  const VER = 'v4.4|'; // bump when the sculpting code changes so stale meshes are regenerated (v4.4: baked AO)
  const FNS = { clamp, lerp, smin, smax, PE, PC, sdPrim, makeSDF, surfaceNets, bakeAO, headPrims, scalpPt, strand, hairPrims, bodyData, headData, hairData, beardData };
  const workers = [], idle = [], queue = [], pending = {}, waiters = [];
  let dbP = null, noWorkers = false, mainBusy = false;
  const stats = { gen: 0, disk: 0, ms: 0, t0: 0, log: [] };
  function install(key, kind, d, args) {
    if (key in REAL_CACHE) return;
    if (kind === 'body') REAL_CACHE[key] = bodyFromData(d);
    else if (kind === 'head') REAL_CACHE[key] = headFromData(d, args[0]);
    else REAL_CACHE[key] = hairGeometry(d, kind === 'hair' ? 25 : 30);
  }
  // ---- IndexedDB (fails silently: the game still works, it just regenerates) ----
  const db = () => dbP || (dbP = new Promise((res) => {
    setTimeout(() => res(null), 2500); // a locked/broken cache must never stall loading
    try { const r = indexedDB.open('science-showdown-meshes', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); }
    catch (e) { res(null); }
  }));
  const idbGet = (k) => db().then(d => d && new Promise(res => { setTimeout(() => res(null), 3000); try { const q = d.transaction('m').objectStore('m').get(VER + k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }));
  const idbPut = (k, v) => db().then(d => { try { if (d) d.transaction('m', 'readwrite').objectStore('m').put(v, VER + k); } catch (e) { } });
  // ---- worker pool (built from the same functions the main thread uses, so results are identical) ----
  function makeWorkers() {
    if (workers.length || noWorkers) return;
    try {
      const src = `const BODY_BONES = ${JSON.stringify(BODY_BONES)};\n` + Object.entries(FNS).map(([n, f]) => `const ${n} = ${f.toString()};`).join('\n') +
        `\nconst FN = { body: bodyData, head: headData, hair: hairData, beard: beardData };
onmessage = (e) => { const { kind, args } = e.data; let d = null, err = null; try { d = FN[kind](...args); } catch (x) { err = String(x && x.stack || x); }
  const tr = []; if (d) for (const k in d) if (d[k] && d[k].buffer) tr.push(d[k].buffer); postMessage({ d, err }, tr); };`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
      for (let i = 0; i < n; i++) {
        const w = new Worker(url);
        w.onmessage = (e) => { const job = w.job; w.job = null; idle.push(w); finish(job, e.data.d, e.data.err); pump(); };
        w.onerror = (e) => { e.preventDefault?.(); const job = w.job; w.job = null; noWorkers = true; if (job) { queue.unshift(job); } pump(); };
        workers.push(w); idle.push(w);
      }
    } catch (e) { noWorkers = true; }
  }
  function finish(job, d, err) {
    if (err) { console.warn('sculpt failed, retrying on main thread', err); noWorkers = true; queue.unshift(job); return; }
    install(job.key, job.kind, d, job.args); stats.gen++; stats.log.push(job.key.slice(0, 22) + "@" + Math.round(performance.now()) + "(" + Math.round(performance.now() - job.t) + ")");
    idbPut(job.key, d ? d : { none: true });
    job.done();
  }
  function pump() {
    if (noWorkers) { // fallback: one job per tick on the main thread (stutters, but never one long freeze)
      if (mainBusy || !queue.length) return; mainBusy = true;
      setTimeout(() => { mainBusy = false; const job = queue.shift(); if (job) { const FN = { body: bodyData, head: headData, hair: hairData, beard: beardData }; finish(job, FN[job.kind](...job.args)); } pump(); }, 30);
      return;
    }
    while (idle.length && queue.length) { const w = idle.pop(), job = queue.shift(); w.job = job; job.t = performance.now(); w.postMessage({ kind: job.kind, args: job.args }); }
  }
  function check() {
    for (let i = waiters.length - 1; i >= 0; i--) if (ready(waiters[i].keys)) { const w = waiters.splice(i, 1)[0]; w.res(); }
    if (!queue.length && !Object.keys(pending).length && stats.t0) { stats.ms = Math.round(performance.now() - stats.t0); stats.t0 = 0; }
  }
  // queue every missing part for these fighters (front = needed right now)
  function need(keys, front) {
    if (GFX.style !== 'real') return;
    makeWorkers(); if (!stats.t0) stats.t0 = performance.now();
    const res = realRes();
    keys.forEach((k, ki) => {
      const c = CHARS[k]; if (!c) return; const pri = front ? -1 : ki;
      for (const [key, kind, args] of realParts(c.spec, k, res)) {
        if (key in REAL_CACHE) continue;
        if (pending[key]) { if (front) { const i = queue.findIndex(j => j.key === key); if (i > 0) { const j = queue.splice(i, 1)[0]; j.pri = -1; queue.unshift(j); } } continue; }
        pending[key] = idbGet(key).then(v => {
          if (key in REAL_CACHE) return;
          if (v) { install(key, kind, v.none ? null : v, args); stats.disk++; return; }
          return new Promise(done => { const job = { key, kind, args, done, pri }; let i = queue.findIndex(j => j.pri > pri); if (i < 0) i = queue.length; queue.splice(i, 0, job); pump(); }); // keep the queue in priority order
        }).catch(() => { }).finally(() => { delete pending[key]; check(); });
      }
    });
  }
  function ready(keys) {
    if (GFX.style !== 'real') return true;
    const res = realRes();
    return keys.every(k => !CHARS[k] || realParts(CHARS[k].spec, k, res).every(p => p[0] in REAL_CACHE));
  }
  function when(keys, urgent = true) { keys = keys.filter(Boolean); if (ready(keys)) return Promise.resolve(); need(keys, urgent); return new Promise(res => { waiters.push({ keys, res }); check(); }); }
  const ALL = () => ['jensen', 'elon', ...ROSTER.map(r => r.key).filter(k => k !== 'jensen' && k !== 'elon')];
  return {
    ver: VER, // sculpt version (the portrait cache keys on it)
    start() { need(ALL(), false); },
    ready, when,
    whenAll() { return when(ALL(), false); }, // waiting for everything must not reshuffle priorities
    stats,
    bench(kind, args) { makeWorkers(); const w = workers[0]; return new Promise(res => { const t0 = performance.now(); const old = w.onmessage; w.onmessage = (e) => { w.onmessage = old; res(Math.round(performance.now() - t0)); }; w.postMessage({ kind, args }); }); },
    debug: () => ({ workers: workers.length, idle: idle.length, busy: workers.filter(w => w.job).map(w => w.job.key.slice(0, 30)), queue: queue.length, pending: Object.keys(pending).length, noWorkers, cached: Object.keys(REAL_CACHE).length }),
  };
})();

