// Records the demo scenes from the live site with CDP screencast -> video/raw/<scene>.mp4
import { chromium } from '/Users/avishasrivastava/second-helping/node_modules/playwright-core/index.mjs';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const SITE = 'https://qday-check.vercel.app';
const RAW = new URL('./raw/', import.meta.url).pathname; mkdirSync(RAW, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function scene(name, fn) {
  if (process.env.ONLY && process.env.ONLY !== name) return;
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const dir = `${RAW}${name}-f`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  const cdp = await ctx.newCDPSession(page); const frames = [];
  cdp.on('Page.screencastFrame', (f) => { const file = `${dir}/${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push({ file, t: f.metadata.timestamp }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await page.goto(SITE + (fn.path ?? '/'), { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1280, maxHeight: 720 });
  await sleep(400);
  await fn(page);
  await sleep(300); await cdp.send('Page.stopScreencast');
  const end = Date.now() / 1000;
  writeFileSync(`${dir}/list.txt`, frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.t ?? end) - f.t).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1).file}'\n`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${dir}/list.txt`, '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=white,fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', `${RAW}${name}.mp4`]);
  await ctx.close(); console.log('recorded', name, frames.length);
}
const smooth = (page, to, ms) => page.evaluate(async ([to, ms]) => { const from = scrollY, t0 = performance.now(); await new Promise((res) => { const st = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; scrollTo(0, from + (to - from) * e); k < 1 ? requestAnimationFrame(st) : res(); }; requestAnimationFrame(st); }); }, [to, ms]);
const top = (page, sel, off = 70) => page.evaluate(([s, o]) => document.querySelector(s).getBoundingClientRect().top + scrollY - o, [sel, off]);
const typeCheck = async (page, host) => { await page.fill('#host', ''); await page.click('#host'); await page.keyboard.type(host, { delay: 70 }); await sleep(300); await page.click('#check-form button'); await page.waitForSelector('.grade', { timeout: 15000 }); };

await scene('s1', async (p) => { await sleep(4000); await p.click('#host'); await p.keyboard.type('github.com', { delay: 90 }); await sleep(6500); });
await scene('s2', async (p) => { await p.fill('#host', 'github.com'); await sleep(500); await p.click('#check-form button'); await p.waitForSelector('.grade'); await sleep(1500); await smooth(p, await top(p, '#result'), 1500); await sleep(5000); await smooth(p, (await top(p, '#result')) + 260, 1800); await sleep(3500); });
await scene('s3', async (p) => { await typeCheck(p, 'cloudflare.com'); await smooth(p, await top(p, '#result'), 1200); await sleep(3500); await smooth(p, 0, 800); await typeCheck(p, 'bits-pilani.ac.in'); await smooth(p, await top(p, '.fix', 140), 1500); await sleep(3500); });
await scene('s4', async (p) => { await p.click('#bulk summary'); await smooth(p, await top(p, '#bulk'), 1000); await p.fill('#bulk-hosts', 'ox.ac.uk\ncam.ac.uk\nmit.edu\nstanford.edu\nnhs.uk\nwho.int\nirs.gov\ngov.uk'); await sleep(400); await p.click('#bulk-run'); await p.waitForSelector('#bulk-csv:not([hidden])', { timeout: 30000 }); await smooth(p, (await top(p, '#bulk')) + 200, 1200); await sleep(3500); });
await scene('s5', async (p) => { await smooth(p, await top(p, '#why'), 1500); await p.selectOption('#shor-n', '21'); await sleep(800); await p.click('#shor-run'); await p.waitForSelector('.hist'); await sleep(1500); await smooth(p, await top(p, '#shor .step:nth-child(2)', 80), 2000); await sleep(5500); });
await scene('s6', Object.assign(async (p) => { await p.selectOption('#shor-n', '21'); await p.click('#shor-run'); await p.waitForSelector('.hist'); await p.evaluate(() => scrollTo(0, document.querySelector('#shor .step:nth-child(3)').getBoundingClientRect().top + scrollY - 80)); await sleep(2500); await p.click('.measure'); await sleep(1300); await p.click('.measure5'); await sleep(800); await smooth(p, (await top(p, '#shor .step:nth-child(3)', 80)) + 330, 1800); await sleep(3800); }, { path: '/#why' }));
await scene('s7', Object.assign(async (p) => { await p.evaluate(() => scrollTo(0, document.querySelector('#when').getBoundingClientRect().top + scrollY - 70)); await sleep(1500); await p.click('[data-x="25"]'); await sleep(2200); for (let v = 12; v <= 28; v++) { await p.evaluate((v) => { const z = document.querySelector('#z'); z.value = String(v); z.dispatchEvent(new Event('input', { bubbles: true })); }, v); await sleep(160); } await sleep(1600); await p.click('[data-x="1"]'); await sleep(1500); }, { path: '/#when' }));
await b.close();
