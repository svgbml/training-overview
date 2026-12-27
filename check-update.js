// node check-update.js    (needs Playwright)
// Runs full updates of the built file in a real browser, with invented answers from GitHub and a stand-in for the save window.
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process'), { chromium } = require('playwright'), TOOL = require('./tool.js');
(async () => {
  execFileSync(process.execPath, [path.join(__dirname, 'build.js')]);
  const old = fs.readFileSync(path.join(__dirname, 'dist', TOOL.file), 'utf8'), fresh = old.replace(`version: '${TOOL.version}'`, "version: '99.0.0'");
  assert.notEqual(old, fresh);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'update-')), file = path.join(work, 'Mijn overzicht.html'); // a renamed copy, as people do
  const hevy = 'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps\nMine,"1 Dec 2026, 18:00","1 Dec 2026, 19:00",Squat,0,normal,80,5\n';
  const browser = await chromium.launch();
  async function session({ picker = 'replace', version = '99.0.0', sha256 = crypto.createHash('sha256').update(fresh).digest('hex'), online = true } = {}) {
    fs.writeFileSync(file, old);
    const context = await browser.newContext({ acceptDownloads: true }), net = { asked: [], online, version };
    await context.route(/^https?:/, r => { const url = r.request().url(), headers = { 'access-control-allow-origin': '*' }; net.asked.push(url);
      return !net.online ? r.abort() : url.endsWith('latest.json') ? r.fulfill({ headers, json: { version: net.version, sha256 } }) : r.fulfill({ headers, body: fresh }); });
    await context.exposeFunction('write', b64 => { if (picker === 'replace') fs.writeFileSync(file, Buffer.from(b64, 'base64')); });
    await context.addInitScript(kind => {
      if (kind === 'none') { delete window.showSaveFilePicker; return; }
      window.showSaveFilePicker = async () => { let bytes; return { createWritable: async () => ({ write: async b => { bytes = new Uint8Array(b); },
        close: () => window.write(btoa(Array.from(bytes, x => String.fromCharCode(x)).join(''))) }) }; };
    }, picker);
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('file://' + encodeURI(file));
    const says = (id, s) => page.waitForFunction(([i, x]) => document.getElementById(i).textContent.includes(x), [id, s]);
    const reach = p => page.evaluate(u => fetch(u).then(() => true, () => false), `https://raw.githubusercontent.com/svgbml/${p || TOOL.id}/program/latest.json`);
    const open = () => page.setInputFiles('#file', { name: 'h.csv', mimeType: 'text/csv', buffer: Buffer.from(hevy) });
    return { context, page, net, says, reach, open, end: async () => { assert.deepEqual(errors, []); await context.close(); } };
  }

  let s = await session({ version: TOOL.version }); // nothing new
  await s.says('updateState', 'nieuwste versie'); assert(await s.page.isHidden('#update'));
  assert.equal(await s.reach(), true); assert.equal(await s.reach('other'), false, 'only its own updates');
  await s.open(); await s.says('status', '1 uit Hevy');
  let n = s.net.asked.length; assert.equal(await s.reach(), false, 'blocked while an export is open'); assert.equal(s.net.asked.length, n);
  await s.page.reload(); await s.says('status', '1 uit Hevy'); assert.equal(s.net.asked.length, n, 'once a day');
  assert.equal(await s.reach(), false, 'blocked again after a restart with stored exports');
  // Asking by hand works with stored exports, keeps them, and so does the update itself.
  s.net.version = '99.0.0'; await s.page.click('#updateCheck'); await s.says('updateText', '99.0.0'); await s.says('status', '1 uit Hevy');
  await s.page.click('#updateInstall'); await s.says('updateText', 'Bijgewerkt naar versie 99.0.0'); await s.says('status', '1 uit Hevy');
  assert.equal(fs.readFileSync(file, 'utf8'), fresh); await s.end();

  s = await session({ picker: 'elsewhere' }); await s.page.click('#updateInstall'); await s.says('updateText', 'nog het oude bestand'); await s.end();

  s = await session({ picker: 'none' });
  const [d] = await Promise.all([s.page.waitForEvent('download'), s.page.click('#updateInstall')]);
  assert.equal(fs.readFileSync(await d.path(), 'utf8'), fresh); await s.says('updateText', 'bij je downloads'); await s.end();

  s = await session({ sha256: 'wrong' }); await s.says('updateState', 'lukte niet'); assert(await s.page.isHidden('#update'), 'a damaged download is not offered'); await s.end();

  s = await session({ online: false }); await s.says('updateState', 'lukte niet'); await s.open(); await s.says('status', '1 uit Hevy');
  await s.page.uncheck('#updateAuto'); await s.page.evaluate(() => localStorage.setItem('training-overview-update-checked', '0'));
  n = s.net.asked.length; await s.page.reload(); await s.says('status', '1 uit Hevy'); assert.equal(s.net.asked.length, n, 'switched off'); await s.end();
  await browser.close(); fs.rmSync(work, { recursive: true }); console.log('Updates work.');
})().catch(e => { console.error(e); process.exit(1); });
