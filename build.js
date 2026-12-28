// Makes dist/Trainingsoverzicht.html: the whole program in one file that opens with a double click.
// The content security policy makes the browser refuse every connection except to this program's own updates.
const fs = require('node:fs'), path = require('node:path'), TOOL = require('./tool.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), dist = path.join(__dirname, 'dist');
const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src https://raw.githubusercontent.com/svgbml/${TOOL.id}/program/; form-action 'none'; base-uri 'none'">`;
const html = read('index.html').replace('<meta charset="utf-8">', m => `${m}\n${csp}`)
  .replace(/<link rel="stylesheet" href="(.+?)">/, (_, f) => `<style>\n${read(f).replace(/url\((.+?)\)/g, (_, u) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, u), 'base64')})`)}</style>`)
  .replace(/<script src="(.+?)"><\/script>/g, (_, f) => `<script>\n${read(f)}</script>`);
// The licences of fonts and libraries ask that their text travels along, so it goes in at the end as a comment.
const licences = fs.readdirSync(__dirname, { recursive: true }).map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /licen[cs]e[^/]*$/i.test(f) && f !== 'LICENSE' && !/^(\.git|node_modules|dist|shots)\//.test(f)).sort()
  .map((f) => `<!-- ${f}\n${read(f).replaceAll('--' + '>', '-- >')}\n-->\n`).join('');
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, TOOL.file), html + licences);
