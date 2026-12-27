// Updates for the downloaded file, after the updater of svgbml/tool-starter.
// Opened exports are kept in the browser and come back at every start. So every check runs at the start,
// before they are loaded; after that seal() makes the browser refuse all connections.
const isNewer = (a, b) => { // is version a newer than version b?
  const [x, y] = [a, b].map(v => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
if (typeof module !== 'undefined') module.exports = { isNewer };
else {
  const $ = id => document.getElementById(id), key = k => `${TOOL.id}-update-${k}`;
  const recall = (k, or = null) => { try { return JSON.parse(localStorage.getItem(key(k))) ?? or; } catch { return or; } };
  const remember = (k, v) => { try { localStorage.setItem(key(k), JSON.stringify(v)); } catch { } };
  // A page on the web is always the newest version.
  const canUpdate = location.protocol === 'file:', source = `https://raw.githubusercontent.com/svgbml/${TOOL.id}/program/`;
  let state = '', newest = null, later = false, sealed = false, done = '', text = {}; // newest: { version, bytes }, downloaded and checked

  function render(t = text) {
    text = t;
    const fill = k => t[k].replace('{v}', newest?.version || done).replace('{now}', TOOL.version);
    const told = state === 'updateDone' || state === 'updateElsewhere';
    $('updates').hidden = !canUpdate; $('update').hidden = !(newest || told) || later;
    $('updateText').textContent = state ? fill(state) : '';
    $('updateInstall').hidden = !newest || state === 'updateSaved';
    $('updateState').textContent = [t.versionNow.replace('{now}', TOOL.version), state && fill(state)].filter(Boolean).join(' ');
    $('updateAuto').checked = recall('auto', true); $('updateCheck').disabled = state === 'updateBusy';
    $('updatePage').href = `https://github.com/svgbml/${TOOL.id}/releases`;
  }
  async function check(signal) {
    state = 'updateBusy'; render();
    const get = async name => { const r = await fetch(source + name, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal }); if (!r.ok) throw new Error(r.status); return r; };
    try {
      const { version, sha256 } = await (await get('latest.json')).json();
      if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version');
      remember('newest', version);
      if (isNewer(version, TOOL.version)) {
        const bytes = await (await get(`v${version}.html`)).arrayBuffer();
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
        if (hash !== sha256) throw new Error('incomplete download');
        newest = { version, bytes }; state = 'updateNew';
      } else state = 'updateNone';
    } catch { state = 'updateFail'; } // offline, no release yet, or an incomplete download
    remember('checked', Date.now()); render();
  }
  // Call and await this before loading private data. Gives up after 6 seconds.
  async function start(t) {
    const installed = recall('installed'), force = recall('force'); // both set just before a restart
    remember('installed', null); remember('force', null);
    if (installed) { done = installed; state = installed === TOOL.version ? 'updateDone' : 'updateElsewhere'; }
    render(t);
    if (!canUpdate || installed) return;
    if (force || (recall('auto', true) && (Date.now() - recall('checked', 0) > 864e5 || isNewer(recall('newest') || TOOL.version, TOOL.version)))) await check(AbortSignal.timeout(6000));
  }
  function seal() {
    if (sealed || !canUpdate) return; sealed = true;
    document.head.append(Object.assign(document.createElement('meta'), { httpEquiv: 'Content-Security-Policy', content: "connect-src 'none'" }));
  }
  // Chrome and Edge can replace the program itself; other browsers save the new file as a download.
  async function install() {
    const { version, bytes } = newest;
    if (!window.showSaveFilePicker) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes], { type: 'text/html' })), download: TOOL.file });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); state = 'updateSaved'; return render();
    }
    try {
      const own = decodeURIComponent(location.pathname.split('/').pop()) || TOOL.file;
      const handle = await showSaveFilePicker({ id: 'program', startIn: 'downloads', suggestedName: own, types: [{ accept: { 'text/html': ['.html'] } }] });
      const out = await handle.createWritable(); await out.write(bytes); await out.close();
      remember('installed', version); location.reload(); // the same file, now with the new version in it
    } catch (e) { if (e.name !== 'AbortError') { state = 'updateWriteFail'; render(); } } // AbortError: the person closed the window
  }
  $('updateInstall').onclick = install;
  $('updateLater').onclick = () => { later = true; render(); };
  $('updateAuto').onchange = () => remember('auto', $('updateAuto').checked);
  $('updateCheck').onclick = () => { remember('force', true); location.reload(); };
  window.Updater = { start, render, seal };
}
