import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { LISTS } from '../landing/hero-demo.js';

const root = process.cwd();
const extensionPath = path.join(root, '.output/chrome-mv3');
const out = path.join(root, 'landing/assets');
mkdirSync(out, { recursive: true });

const browser = await chromium.launchPersistentContext('', {
  headless: true,
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  viewport: { width: 1600, height: 1000 },
  colorScheme: 'dark',
  deviceScaleFactor: process.argv[2] === '--demo' ? 1 : 2,
});

const save = async (name, buffer) => {
  execFileSync('magick', ['png:-', '-quality', '91', path.join(out, `${name}.webp`)], {
    input: buffer,
  });
  const dims = execFileSync('identify', ['-format', '%wx%h', path.join(out, `${name}.webp`)], {
    encoding: 'utf8',
  });
  console.log(`landing/assets/${name}.webp  ${dims}`);
};

async function captureDemo(page, worker, libraryUrl, popupUrl, scheme) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: 360, height: 500 });
  const total = LISTS.reduce((count, list) => count + list.tabs.length, 0);
  const tabIds = await worker.evaluate(async (count) => {
    const tabs = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        chrome.tabs.create({ url: `https://example.com/demo/${index}`, active: false }),
      ),
    );
    return tabs.map((tab) => tab.id);
  }, total);
  await page.goto(popupUrl);
  await page
    .locator('.popup-action .count')
    .filter({ hasText: new RegExp(`^${total}$`) })
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  await save(`demo-popup-${scheme}`, await page.locator('.popup').screenshot());
  await worker.evaluate((ids) => chrome.tabs.remove(ids), tabIds);

  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(libraryUrl.replace('#/', '#/settings'));
  const createdAt = Date.UTC(2025, 8, 18, 10);
  const stacks = LISTS.map((list, index) => ({
    title: list.name,
    orderKey: `a${index}`,
    pinned: false,
    locked: false,
    collapsed: index > 0,
    color: list.color.slice(9, -1),
    createdAt,
    updatedAt: createdAt,
    tabs: list.tabs.map((tab, i) => ({
      url: `https://${tab.domain}/${i}`,
      title: tab.title,
      orderKey: `a${i.toString(36)}`,
      wasPinned: false,
      createdAt,
    })),
  }));
  const backup = {
    app: 'stow',
    formatVersion: 2,
    exportedAt: new Date(createdAt).toISOString(),
    settings: { theme: 'system' },
    stacks,
  };
  await page.locator('input[type="file"]').setInputFiles({
    name: 'demo-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.goto(libraryUrl);
  await page.locator('.tab-row').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.toast').first().waitFor({ state: 'hidden' });
  await save(`demo-library-${scheme}`, await page.screenshot());

  const search = page.locator('.search-input');
  await search.fill('flights');
  await page.getByText('2 matches in 2 lists').waitFor();
  await search.blur();
  const restore = page
    .locator('.stack-head')
    .filter({ hasText: 'Trip' })
    .getByRole('button', { name: 'Restore all' });
  await restore.hover();
  console.log('Demo restore control:', await restore.boundingBox());
  await save(`demo-search-${scheme}`, await page.screenshot());
  await restore.click();
  await page.getByText('Restored 11 tabs.', { exact: true }).waitFor();
  await save(`demo-restore-${scheme}`, await page.screenshot());
}

try {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
  const id = new URL(worker.url()).host;
  const page = await browser.newPage();
  const libraryUrl = `chrome-extension://${id}/library.html#/`;
  const popupUrl = `chrome-extension://${id}/popup.html`;

  if (process.argv[2] === '--demo') {
    await browser.route('https://**/*', (route) => route.fulfill({ body: 'Stow demo fixture' }));
    await captureDemo(page, worker, libraryUrl, popupUrl, process.argv[3] ?? 'dark');
  } else {
    const groups = [
      {
        title: 'Docs',
        color: 'blue',
        tabs: [
          ['https://developer.chrome.com/docs/extensions', 'Chrome Extensions documentation'],
          ['https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API', 'IndexedDB API'],
          ['https://web.dev/articles/bfcache', 'Back/forward cache'],
          ['https://developer.chrome.com/docs/webstore', 'Chrome Web Store'],
        ],
      },
      {
        title: 'Design',
        color: 'purple',
        tabs: [
          ['https://www.figma.com/', 'Figma'],
          ['https://fonts.google.com/specimen/Inter', 'Inter'],
          ['https://www.w3.org/WAI/WCAG22/quickref/', 'WCAG 2.2 Quick Reference'],
        ],
      },
      {
        title: 'Build',
        color: 'green',
        tabs: [
          ['https://github.com/microsoft/playwright', 'Playwright · web testing'],
          ['https://dexie.org/', 'Dexie.js'],
          ['https://zod.dev/', 'Zod'],
          ['https://www.electronjs.org/', 'Electron'],
        ],
      },
    ];

    // Serve fixture titles in the browser without depending on remote sites.
    const titles = new Map(groups.flatMap((group) => group.tabs));
    await browser.route('https://**/*', async (route) => {
      const url = route.request().url();
      const title =
        titles.get(url) ?? (url.startsWith('https://example.com/?tab=') ? 'Example tab' : null);
      if (!title) return route.abort();
      await route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><title>${title}</title>`,
      });
    });

    await Promise.all(
      groups.flatMap((group) =>
        group.tabs.map(async ([url]) => {
          const tab = await browser.newPage();
          await tab.goto(url);
          return tab;
        }),
      ),
    );
    await worker.evaluate(async (groups) => {
      const win = await chrome.windows.getCurrent();
      const tabs = await chrome.tabs.query({ windowId: win.id });
      for (const group of groups) {
        const ids = [];
        for (const [url] of group.tabs) {
          const tab = tabs.find((item) => item.url === url);
          if (tab?.id === undefined) throw new Error(`Missing fixture tab: ${url}`);
          ids.push(tab.id);
        }
        const groupId = await chrome.tabs.group({
          tabIds: ids,
          createProperties: { windowId: win.id },
        });
        await chrome.tabGroups.update(groupId, { title: group.title, color: group.color });
      }
    }, groups);
    await page.bringToFront();

    await page.goto(libraryUrl);
    await page.waitForSelector('.topbar');
    await page
      .getByRole('banner')
      .getByRole('button', { name: /stow this window/i })
      .click();
    await page.waitForSelector('.tab-row');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.toast').first().waitFor({ state: 'hidden' });

    const openLibrary = async (width, height, scheme) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(libraryUrl);
      await page.reload();
      await page.waitForSelector('.tab-row');
      await page.evaluate(() => document.fonts.ready);
    };

    const shootLibrary = async (name, width, height, scheme) => {
      await openLibrary(width, height, scheme);
      await save(name, await page.screenshot());
    };

    await shootLibrary('library-dark', 1440, 900, 'dark');
    await shootLibrary('library-light', 1440, 900, 'light');
    await shootLibrary('library-mobile-dark', 390, 844, 'dark');
    await shootLibrary('library-mobile-light', 390, 844, 'light');

    const shootSearch = async (name, width, height, scheme) => {
      await openLibrary(width, height, scheme);
      const search = page.locator('.search-input');
      await search.fill('web');
      await page.getByText('4 matches in 2 lists').waitFor();
      await search.blur();
      await save(name, await page.screenshot());
    };

    await shootSearch('search-step-dark', 720, 440, 'dark');
    await shootSearch('search-step-light', 720, 440, 'light');
    await shootSearch('search-mobile-dark', 390, 460, 'dark');
    await shootSearch('search-mobile-light', 390, 460, 'light');

    const shootRestore = async (name, width, height, scheme) => {
      await openLibrary(width, height, scheme);
      const row = page.locator('.tab-row').first();
      await row.hover();
      await row.locator('input[type=checkbox]').check();
      await page.waitForSelector('.bulk-bar');
      await save(name, await page.screenshot());
    };

    await shootRestore('restore-step-dark', 720, 440, 'dark');
    await shootRestore('restore-step-light', 720, 440, 'light');
    await shootRestore('restore-mobile-dark', 390, 500, 'dark');
    await shootRestore('restore-mobile-light', 390, 500, 'light');

    await worker.evaluate(async () => {
      const win = await chrome.windows.getCurrent();
      for (let index = 0; index < 7; index += 1) {
        await chrome.tabs.create({
          url: `https://example.com/?tab=${index + 1}`,
          active: false,
          windowId: win.id,
        });
      }
    });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(popupUrl);
    await page.waitForSelector('.popup-action');
    await page.evaluate(() => document.fonts.ready);
    console.log(
      'popup actions:',
      (await page.locator('.popup-actions').textContent())?.replace(/\n/g, ' | '),
    );
    await save('popup-dark', await page.locator('.popup').screenshot());

    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    await page.waitForSelector('.popup-action');
    await page.evaluate(() => document.fonts.ready);
    await save('popup-light', await page.locator('.popup').screenshot());
  }
} finally {
  await browser.close();
}
