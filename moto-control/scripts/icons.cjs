// Gera os ícones PNG do PWA a partir de public/favicon.svg (usa o Chromium do Playwright).
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const svg = readFileSync(path.join(__dirname, '../public/favicon.svg'), 'utf8');
(async () => {
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(size, file, pad = 0, bg = 'transparent') {
  await page.setViewportSize({ width: size, height: size });
  const inner = size - pad * 2;
  await page.setContent(`<html><body style="margin:0;background:${bg}"><div style="padding:${pad}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  await page.screenshot({ path: path.join(__dirname, '../public', file), omitBackground: bg === 'transparent' });
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(512, 'icon-maskable-512.png', 56, '#050505');
await render(180, 'apple-touch-icon.png', 0, '#050505');
await browser.close();
console.log('ícones gerados');

})();
