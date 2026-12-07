// Layout audit: horizontal overflow, overlapping siblings, clipped text, content hidden under the tab bar.
// Layout audit. Needs the demo app running (`./run.sh demo`, port 8001) and Playwright:
//   npm i -D playwright && npx playwright install chromium     (once, not part of the app's dependencies)
//   npm run audit:layout        (BASE=http://localhost:8001, ONLY=ip15-393,ipad-820 to pick sizes)
// Checks, on 12 phone/tablet/desktop sizes and every tile sheet: horizontal overflow, overlapping or
// clipped elements, content hidden under the tab bar, console errors. Exits 1 if anything is found.
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  try {
    ({ chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright')); // globally installed
  } catch { /* handled below */ }
}
if (!chromium) {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const BASE = process.env.BASE || 'http://localhost:8001';
const ALLV = {
  'split-320': [320, 700], 'se-375': [375, 667], 'ip15-393': [393, 852], 'max-430': [430, 932],
  'ip-land-844': [844, 390], 'ipad-split-507': [507, 1000], 'ipadmini-744': [744, 1133], 'ipad-820': [820, 1180],
  'ipad-land-1180': [1180, 820], 'ipadpro-1024': [1024, 1366], 'ipadpro-land-1366': [1366, 1024], 'mac-1440': [1440, 900],
};
const VIEWS = process.env.ONLY ? Object.fromEntries(Object.entries(ALLV).filter(([k]) => process.env.ONLY.split(',').includes(k))) : ALLV;
const ROUTES = ['', 'entrainement', 'nutrition', 'reglages'];
const check = () => {
  const out = []; const R = (e) => e.getBoundingClientRect();
  const name = (e) => (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName) + ' "' + (e.innerText || '').slice(0, 24).replace(/\n/g, ' ') + '"';
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`page overflow-x ${document.documentElement.scrollWidth}>${innerWidth}`);
  const scope = document.querySelector('.sheet') || document;
  scope.querySelectorAll('.tile, .section, .pill, .head, .sheet-head, .preset, .rows > div, .field').forEach((box) => {
    const b = R(box);
    const kids = [...box.children].filter((k) => { const r = R(k); return r.width && r.height && getComputedStyle(k).position !== 'absolute'; });
    kids.forEach((k) => { const r = R(k); if (r.right > b.right + 1 || r.left < b.left - 1) out.push(`out of box: ${name(k)} in ${name(box)}`); });
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const a = R(kids[i]), c = R(kids[j]);
      const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (ox > 2 && oy > 2) out.push(`overlap: ${name(kids[i])} × ${name(kids[j])}`);
    }
  });
  scope.querySelectorAll('.num, .label, .muted, h1, h2, .legend, .chip, .t, .s').forEach((e) => {
    if (e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('ellipsis') && getComputedStyle(e).display !== 'inline') out.push(`clipped text: ${name(e)} ${e.scrollWidth}>${e.clientWidth}`);
  });
  return out;
};
(async () => {
  const b = await chromium.launch(); const all = {}; const errs = [];
  for (const [v, [w, h]] of Object.entries(VIEWS)) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1400, isMobile: w < 1100 && w !== 1024 }); const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(v + ' ' + e.message));
    for (const r of ROUTES) {
      await p.goto(`${BASE}/${r}`); await p.waitForTimeout(1500);
      let issues = await p.evaluate(check);
      // last content must clear the tab bar when scrolled to the bottom
      await p.evaluate(() => window.scrollTo(0, 1e6)); await p.waitForTimeout(150);
      const tab = await p.evaluate(() => { const el = document.querySelector('.tabbar'); if (!el) return -1; const t = el.getBoundingClientRect(); if (t.height > t.width) return -1; /* sidebar */ const l = [...document.querySelectorAll('.tiles > *')].pop()?.getBoundingClientRect(); return l ? l.bottom - t.top : -1; });
      if (tab > 0) issues.push(`last tile hidden under tab bar by ${Math.round(tab)}px`);
      // open every tile sheet
      const n = await p.locator('.tiles > button:visible, .stat:visible, .head-express:visible').count();
      for (let i = 0; i < n; i++) {
        await p.evaluate(() => window.scrollTo(0, 0));
        const btn = p.locator('.tiles > button:visible, .stat:visible, .head-express:visible').nth(i); const label = (await btn.getAttribute('aria-label')) || (await btn.innerText()).slice(0, 20);
        await btn.click(); await p.waitForTimeout(900);
        const s = await p.evaluate(check); issues.push(...s.map((x) => `[sheet ${label}] ${x}`));
        const fit = await p.evaluate(() => { const s = document.querySelector('.sheet')?.getBoundingClientRect(); return s ? [s.top, s.bottom, innerHeight] : null; });
        if (fit && (fit[0] < -1 || fit[1] > fit[2] + 1)) issues.push(`[sheet ${label}] off-screen ${fit.map(Math.round)}`);
        await p.keyboard.press('Escape'); await p.waitForTimeout(250);
      }
      if (issues.length) all[`${v} /${r}`] = [...new Set(issues)];
    }
    await ctx.close();
  }
  console.log(JSON.stringify(all, null, 1)); console.log('errors:', errs.join('\n') || 'none'); await b.close();
  process.exit(Object.keys(all).length || errs.length ? 1 : 0);
})();
