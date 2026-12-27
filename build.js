// Makes dist/Trainingsoverzicht.html: the whole program in one file that opens with a double click.
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8').replace(/<script src="(.+?)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(f, 'utf8')}</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/Trainingsoverzicht.html', html);
