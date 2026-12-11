// Copies the GitHub Pages site into www/ for Capacitor. The website itself is not changed.
// FITME_ENV=development writes js/env.js pointing at development settings; production is the default.
import { cpSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
const out = 'www', env = process.env.FITME_ENV || 'production';
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const p of ['index.html', 'receiver.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png', 'css', 'js', 'img', 'video', 'data', 'mp', 'vendor'])
  if (existsSync(p)) cpSync(p, `${out}/${p}`, { recursive: true });
writeFileSync(`${out}/js/config.js`, `window.FITME_ENV=${JSON.stringify(env)};\n` + readFileSync('js/config.js', 'utf8'));
console.log(`www/ built for ${env}`);
