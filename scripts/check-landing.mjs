import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';

const root = resolve('landing');
const port = 4178;
const canonical = process.env.LANDING_URL
  ? `${new URL(process.env.LANDING_URL).href.replace(/\/$/, '')}/`
  : 'https://stow-tabs.vercel.app/';
const localUrl = process.env.LANDING_TEST_URL ?? `http://127.0.0.1:${port}`;
const testingRemote = Boolean(process.env.LANDING_TEST_URL);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const server = createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = normalize(join(root, relative));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(res);
});

if (!testingRemote) await new Promise((done) => server.listen(port, '127.0.0.1', done));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});

const failures = [];
const log = (message) => console.log(message);

try {
  for (const width of [320, 375, 640, 768, 1440]) {
    for (const scheme of ['dark', 'light']) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: scheme,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('requestfailed', (request) => errors.push(`failed: ${request.url()}`));

      await page.goto(`${localUrl}/`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((done) => setTimeout(done, 60));
        }
        window.scrollTo(0, 0);
      });
      try {
        await page.waitForFunction(
          () => [...document.images].every((image) => image.complete),
          undefined,
          { timeout: 5000 },
        );
      } catch {
        errors.push('images did not finish loading');
      }

      const metrics = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        h1: document.querySelector('h1')?.textContent?.trim() ?? '',
        h1Count: document.querySelectorAll('h1').length,
        title: document.title,
        description:
          document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
        lang: document.documentElement.lang,
        images: [...document.images].map((image) => ({
          src: image.currentSrc,
          loaded: image.complete && image.naturalWidth > 0,
        })),
        font: getComputedStyle(document.body).fontFamily,
        demoWidth: document.querySelector('.hero-shot [data-stow-demo]')?.clientWidth ?? 0,
        shots: document.querySelectorAll('.hero-shot img, .step-media img, .library-shot img')
          .length,
        missingAlt: [...document.images]
          .filter((image) => image.getAttribute('alt') === null)
          .map((image) => image.currentSrc || image.src),
        emptyAlt: [...document.images]
          .filter(
            (image) =>
              image.getAttribute('alt') === '' &&
              image.closest('.brand') === null &&
              image.closest('[aria-hidden="true"]') === null,
          )
          .map((image) => image.currentSrc || image.src),
        missingDims: [...document.images]
          .filter((image) => !image.getAttribute('width') || !image.getAttribute('height'))
          .map((image) => image.currentSrc || image.src),
      }));

      if (metrics.overflow > 1)
        failures.push(`${width}/${scheme}: horizontal overflow ${metrics.overflow}px`);
      if (!metrics.h1.startsWith('A tab manager for'))
        failures.push(`${width}/${scheme}: missing h1`);
      if (metrics.h1Count !== 1) failures.push(`${width}/${scheme}: h1 count ${metrics.h1Count}`);
      if (metrics.title !== 'Stow: a free, local-first Chrome tab manager')
        failures.push(`${width}/${scheme}: title mismatch`);
      if (
        metrics.description !==
        'Stow is a free, local-first Chrome tab manager: save open tabs as searchable lists, close the clutter, and restore them later. No account, no cloud, no tracking.'
      )
        failures.push(`${width}/${scheme}: description mismatch`);
      if (metrics.canonical !== canonical) failures.push(`${width}/${scheme}: canonical mismatch`);
      if (metrics.lang !== 'en') failures.push(`${width}/${scheme}: lang ${metrics.lang}`);
      const minimumDemoWidth = width < 640 ? width * 0.9 : width <= 1024 ? 500 : 1000;
      if (metrics.demoWidth < minimumDemoWidth)
        failures.push(`${width}/${scheme}: demo frame is only ${metrics.demoWidth}px wide`);
      if (metrics.shots < 5) failures.push(`${width}/${scheme}: screenshots missing`);
      if (!metrics.font.includes('Inter')) failures.push(`${width}/${scheme}: Inter not active`);
      if (metrics.missingAlt.length > 0)
        failures.push(`${width}/${scheme}: missing alt ${metrics.missingAlt.join(', ')}`);
      if (metrics.emptyAlt.length > 0)
        failures.push(`${width}/${scheme}: empty alt ${metrics.emptyAlt.join(', ')}`);
      if (metrics.missingDims.length > 0)
        failures.push(`${width}/${scheme}: missing dimensions ${metrics.missingDims.join(', ')}`);
      for (const image of metrics.images) {
        if (!image.loaded) failures.push(`${width}/${scheme}: image not loaded ${image.src}`);
      }

      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      for (const violation of axe.violations) {
        failures.push(
          `${width}/${scheme}: axe ${violation.id} (${violation.impact}) ${violation.nodes.length} nodes: ${violation.nodes[0]?.target.join(' ')} — ${violation.nodes[0]?.failureSummary?.split('\n')[1] ?? ''}`,
        );
      }

      if (errors.length > 0)
        failures.push(`${width}/${scheme}: console/requests: ${errors.join(' | ')}`);
      log(
        `${width}/${scheme.padEnd(5)} overflow=${metrics.overflow} images=${metrics.images.length} axe=${axe.violations.length} errors=${errors.length}`,
      );
      await context.close();
    }
  }

  for (const asset of [
    'og.png',
    'icon.png',
    'favicon.png',
    'inter-var.woff2',
    'hero-mess-dark.webp',
    'hero-mess-light.webp',
    'hero-mess-mobile-dark.webp',
    'hero-mess-mobile-light.webp',
    'library-dark.webp',
    'library-light.webp',
    'library-mobile-dark.webp',
    'library-mobile-light.webp',
    'popup-dark.webp',
    'popup-light.webp',
    'search-step-dark.webp',
    'search-step-light.webp',
    'search-mobile-dark.webp',
    'search-mobile-light.webp',
    'restore-step-dark.webp',
    'restore-step-light.webp',
    'restore-mobile-dark.webp',
    'restore-mobile-light.webp',
  ]) {
    if (!existsSync(join(root, 'assets', asset))) failures.push(`missing ${asset}`);
  }

  if (!existsSync(join(root, 'sitemap.xml'))) failures.push('missing sitemap.xml');
  if (!existsSync(join(root, 'robots.txt'))) failures.push('missing robots.txt');

  // Search Console serves the verification body from the file's own name; Google rejects a mismatch.
  const verifications = readdirSync(root).filter((name) => /^google[0-9a-z]+\.html$/.test(name));
  if (verifications.length === 0) failures.push('missing google*.html verification file');
  for (const name of verifications) {
    const body = readFileSync(join(root, name), 'utf8').trim();
    if (body !== `google-site-verification: ${name}`)
      failures.push(`search-console: ${name} body is ${JSON.stringify(body)}`);
  }

  {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${localUrl}/`, { waitUntil: 'domcontentloaded' });
    const seo = await page.evaluate(() => {
      const meta = (selector) =>
        document.querySelector(selector)?.getAttribute('content')?.trim() ?? '';
      const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
      const parseErrors = [];
      const blocks = [];
      for (const script of scripts) {
        try {
          blocks.push(JSON.parse(script.textContent));
        } catch (error) {
          parseErrors.push(String(error));
        }
      }
      const nodes = blocks.flatMap((block) => block['@graph'] ?? [block]);
      const faq = nodes.find((node) => node['@type'] === 'FAQPage');
      const app = nodes.find((node) => node['@type'] === 'SoftwareApplication');
      const levels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((heading) =>
        Number(heading.tagName[1]),
      );
      const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
      return {
        title: document.title.trim(),
        description: meta('meta[name="description"]'),
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
        robots: meta('meta[name="robots"]'),
        ogImage: meta('meta[property="og:image"]'),
        ogImageWidth: meta('meta[property="og:image:width"]'),
        twitterCard: meta('meta[name="twitter:card"]'),
        parseErrors,
        blockCount: blocks.length,
        app: app
          ? {
              category: app.applicationCategory ?? '',
              price: app.offers?.price ?? '',
              downloadUrl: app.downloadUrl ?? '',
            }
          : null,
        faqQuestions: (faq?.mainEntity ?? []).map((entry) => entry.name.trim()),
        visibleQuestions: [...document.querySelectorAll('#questions .faq-item h3')].map((h3) =>
          h3.textContent.trim(),
        ),
        levels,
        duplicateIds: ids.filter((id, index) => ids.indexOf(id) !== index),
        brokenAnchors: [...document.querySelectorAll('a[href^="#"]')]
          .map((anchor) => anchor.getAttribute('href').slice(1))
          .filter((target) => target && !document.getElementById(target)),
      };
    });

    if (seo.title !== 'Stow: a free, local-first Chrome tab manager')
      failures.push(`seo: title ${seo.title}`);
    if (seo.title.length > 60) failures.push(`seo: title ${seo.title.length} chars`);
    if (!seo.title.toLowerCase().includes('tab manager')) failures.push('seo: title keywords');
    if (seo.description.length < 110 || seo.description.length > 165)
      failures.push(`seo: description ${seo.description.length} chars`);
    if (!seo.description.toLowerCase().includes('tab manager'))
      failures.push('seo: description keywords');
    if (seo.canonical !== canonical) failures.push(`seo: canonical ${seo.canonical}`);
    for (const selector of ['meta[property="og:url"]', 'meta[name="twitter:image"]']) {
      const value = await page.locator(selector).getAttribute('content');
      const expected = selector.includes('og:url') ? canonical : `${canonical}assets/og.png`;
      if (value !== expected) failures.push(`seo: ${selector} ${value}`);
    }
    const screenshot = await page.evaluate(
      () =>
        [...document.querySelectorAll('script[type="application/ld+json"]')]
          .map((block) => JSON.parse(block.textContent))
          .find((data) => data['@type'] === 'SoftwareApplication')?.screenshot,
    );
    if (screenshot !== `${canonical}assets/library-dark.webp`)
      failures.push(`seo: JSON-LD screenshot ${screenshot}`);
    if (!seo.robots.includes('index')) failures.push(`seo: robots ${seo.robots}`);
    if (seo.ogImage !== `${canonical}assets/og.png`) failures.push(`seo: og:image ${seo.ogImage}`);
    if (seo.ogImageWidth !== '1200') failures.push(`seo: og:image:width ${seo.ogImageWidth}`);
    if (seo.twitterCard !== 'summary_large_image')
      failures.push(`seo: twitter:card ${seo.twitterCard}`);
    if (seo.parseErrors.length > 0)
      failures.push(`seo: JSON-LD parse ${seo.parseErrors.join(' | ')}`);
    if (seo.blockCount !== 2) failures.push(`seo: JSON-LD blocks ${seo.blockCount}`);
    if (!seo.app) failures.push('seo: missing SoftwareApplication');
    else {
      if (seo.app.category !== 'BrowserApplication')
        failures.push(`seo: applicationCategory ${seo.app.category}`);
      if (String(seo.app.price) !== '0') failures.push(`seo: offers.price ${seo.app.price}`);
      if (!seo.app.downloadUrl.startsWith('https://'))
        failures.push(`seo: downloadUrl ${seo.app.downloadUrl}`);
    }
    if (seo.visibleQuestions.length < 5)
      failures.push(`seo: question rows ${seo.visibleQuestions.length}`);
    if (seo.faqQuestions.join('|') !== seo.visibleQuestions.join('|'))
      failures.push('seo: FAQPage questions do not match the visible questions');
    for (let index = 1; index < seo.levels.length; index += 1) {
      if (seo.levels[index] > seo.levels[index - 1] + 1)
        failures.push(`seo: heading jump h${seo.levels[index - 1]} to h${seo.levels[index]}`);
    }
    if (seo.duplicateIds.length > 0)
      failures.push(`seo: duplicate ids ${seo.duplicateIds.join(', ')}`);
    if (seo.brokenAnchors.length > 0)
      failures.push(`seo: broken anchors ${seo.brokenAnchors.join(', ')}`);

    const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    if (locations.length !== 1 || locations[0] !== canonical)
      failures.push(`seo: sitemap locs ${locations.join(', ')}`);
    if (!/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sitemap))
      failures.push('seo: sitemap lastmod missing');
    if (
      !readFileSync(join(root, 'robots.txt'), 'utf8').includes(`Sitemap: ${canonical}sitemap.xml`)
    )
      failures.push('seo: robots.txt sitemap line');
    const demo = readFileSync(join(root, 'demo.html'), 'utf8');
    if (!/<meta name="robots" content="noindex/.test(demo))
      failures.push('seo: demo.html is not noindex');
    if (testingRemote) {
      for (const path of ['demo.html', 'HERO-DEMO.md']) {
        const response = await page.request.get(`${localUrl}/${path}`);
        if (response.status() !== 404)
          failures.push(`deployment: ${path} must not be public (${response.status()})`);
      }
      for (const path of ['sitemap.xml', 'robots.txt', 'assets/og.png']) {
        const response = await page.request.get(`${localUrl}/${path}`);
        if (!response.ok()) failures.push(`deployment: ${path} returned ${response.status()}`);
      }
    }

    log(
      `seo title=${seo.title.length}ch description=${seo.description.length}ch questions=${seo.visibleQuestions.length} headings=${seo.levels.length}`,
    );
    await context.close();
  }

  {
    const context = await browser.newContext({
      viewport: { width: 375, height: 800 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${localUrl}/`, { waitUntil: 'networkidle' });
    const toggle = page.locator('.menu-toggle');
    if (!(await toggle.isVisible())) failures.push('menu: toggle not visible at 375');
    await toggle.click();
    if ((await toggle.getAttribute('aria-expanded')) !== 'true')
      failures.push('menu: aria-expanded not true after open');
    if (!(await page.locator('#nav-panel').isVisible())) failures.push('menu: panel not visible');
    await page.keyboard.press('Escape');
    if ((await toggle.getAttribute('aria-expanded')) !== 'false')
      failures.push('menu: aria-expanded not false after Escape');
    if (!(await page.locator('#nav-panel').isHidden())) failures.push('menu: panel not hidden');
    if (!(await toggle.evaluate((element) => element === document.activeElement)))
      failures.push('menu: focus not restored to toggle');
    log('menu: opens, Escape closes, focus restored');
    await context.close();
  }

  {
    const context = await browser.newContext({
      viewport: { width: 375, height: 800 },
      javaScriptEnabled: false,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${localUrl}/`, { waitUntil: 'networkidle' });
    const nojs = await page.evaluate(() => ({
      menu: getComputedStyle(document.querySelector('.menu-toggle')).display,
      nav: getComputedStyle(document.querySelector('.no-js-nav')).display,
      links: document.querySelectorAll('.no-js-nav a').length,
      poster: (() => {
        const image = document.querySelector('.hero-demo__fallback img');
        return image?.naturalWidth > 0 && image.checkVisibility();
      })(),
    }));
    if (nojs.menu !== 'none') failures.push(`no-js: menu toggle ${nojs.menu}`);
    if (nojs.nav !== 'flex') failures.push(`no-js: nav ${nojs.nav}`);
    if (nojs.links !== 3) failures.push(`no-js: ${nojs.links} nav links`);
    if (!nojs.poster) failures.push('no-js: demo poster missing');
    log(`no-js: static nav, no menu toggle, demo poster visible`);
    await context.close();
  }

  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${localUrl}/`, { waitUntil: 'networkidle' });
    const stage = page.locator('[data-stow-demo]');
    const toggle = page.getByRole('button', { name: 'Pause demo' });
    await page.waitForFunction(
      () => document.querySelector('[data-stow-demo]').__stowDemo.getTime() > 0,
    );
    await toggle.click();
    const pausedAt = await stage.evaluate((host) => host.__stowDemo.getTime());

    const walkthrough = page.locator('#how');
    await page.waitForFunction(() => document.querySelector('#how').classList.contains('is-live'));
    const howTop = await walkthrough.evaluate((section) => section.offsetTop);
    await page.evaluate((top) => window.scrollTo(0, top + innerHeight * 0.8), howTop);
    await page.waitForFunction(() =>
      document.querySelector('#how .mo-pc__step:last-child').classList.contains('is-on'),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Play demo' }).click({ trial: true });
    if ((await stage.evaluate((host) => host.__stowDemo.getTime())) !== pausedAt)
      failures.push('motion: demo resumed after a user pause');
    await page.getByRole('button', { name: 'Play demo' }).click();
    await page.waitForFunction(
      (time) => document.querySelector('[data-stow-demo]').__stowDemo.getTime() > time,
      pausedAt,
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(
      () =>
        !document.querySelector('[data-stow-demo]').__stowDemo.isPlaying() &&
        !document.querySelector('#how').classList.contains('is-live'),
    );
    if (errors.length > 0) failures.push(`motion: console/requests: ${errors.join(' | ')}`);
    log('motion: autoplay, persistent pause, resume, walkthrough chapters, and reduced motion');
    await context.close();
  }

  if (!testingRemote) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(`${localUrl}/demo.html`, { waitUntil: 'networkidle' });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const beats = await page.evaluate(() => {
        const opacity = (selector) =>
          Number(getComputedStyle(document.querySelector(selector)).opacity);
        const clickHits = (time, selector) => {
          window.__demo.seek(time);
          const ripple = document.querySelector('.sd-ripple').getBoundingClientRect();
          const target = document.querySelector(selector).getBoundingClientRect();
          const stage = document.querySelector('.sd').getBoundingClientRect();
          const x = ripple.x + ripple.width / 2;
          const y = ripple.y + ripple.height / 2;
          return [target, stage].every(
            (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
          );
        };

        const loaded = (selector) => document.querySelector(selector).naturalWidth > 0;
        const icon =
          loaded('[data-stow-btn] img') &&
          document.querySelector('[data-stow-btn] img').currentSrc.endsWith('/assets/icon.png?v=2');
        window.__demo.seek(3.3);
        const popup = opacity('[data-popup]') > 0.95 && loaded('[data-popup] img');
        const saveClick = clickHits(3.57, '[data-popup-save]');
        window.__demo.seek(5.6);
        const library = opacity('[data-lib]') === 1 && opacity('[data-popup]') === 0;
        const searchClick = clickHits(6.92, '[data-search]');
        window.__demo.seek(8.4);
        const search = opacity('[data-search-frame]') === 1 && loaded('[data-search-frame] img');
        const restoreClick = clickHits(9.52, '[data-restore-all]');
        window.__demo.seek(10.6);
        const restore =
          opacity('[data-restore-frame]') === 1 &&
          loaded('[data-restore-frame] img') &&
          opacity('[data-restored="10"]') === 1 &&
          document.querySelector('[data-count]').textContent === '11';
        window.__demo.seek(1.6);
        return { icon, popup, saveClick, library, searchClick, search, restoreClick, restore };
      });
      for (const [beat, passed] of Object.entries(beats)) {
        if (!passed) failures.push(`player ${width}px: ${beat} beat did not render as expected`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => window.__demo.isPlaying() && window.__demo.getTime() > 1.6);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    if (await page.evaluate(() => window.__demo.isPlaying()))
      failures.push('player: pause did not stop playback');
    log('player: explicit play and pause with reduced motion enabled');
    await context.close();
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} landing check(s) failed:`);
    for (const failure of failures) console.error(` - ${failure}`);
    process.exitCode = 1;
  } else {
    log('\nlanding: all checks passed');
  }
} finally {
  await browser.close();
  if (!testingRemote) await new Promise((done) => server.close(done));
}
