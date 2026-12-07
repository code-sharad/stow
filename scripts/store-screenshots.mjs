import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const output = 'docs/store-screenshots';
const viewport = { width: 1280, height: 800 };

const settings = {
  toolbarClick: 'popup',
  afterStow: 'stay',
  ignorePinnedTabs: true,
  stowIncognito: false,
  preserveBrowserGroups: true,
  ignoredSites: [],
  dedupe: 'global',
  stripTrackingForDedupe: true,
  restoreTarget: 'current-window',
  removeOnRestore: true,
  restorePinned: true,
  restoreGroups: true,
  openLibraryOnStartup: false,
  pinLibraryTab: false,
  theme: 'dark',
  density: 'comfortable',
  showFavicons: true,
  trashRetentionDays: 30,
  autoBackup: 'off',
};

// Real pages, so the library shows believable domains instead of 127.0.0.1.
const stacks = [
  {
    title: 'Design references',
    orderKey: 'a1',
    pinned: true,
    locked: false,
    collapsed: false,
    color: 'blue',
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    tabs: [
      {
        url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout',
        title: 'CSS grid layout',
        orderKey: 'a1',
        wasPinned: false,
        createdAt: 1_700_000_000_000,
      },
      {
        url: 'https://web.dev/articles/color-contrast',
        title: 'Color and contrast',
        orderKey: 'a2',
        wasPinned: false,
        createdAt: 1_700_000_000_000,
      },
      {
        url: 'https://www.figma.com/blog/design-systems/',
        title: 'Design systems that scale',
        orderKey: 'a3',
        wasPinned: false,
        createdAt: 1_700_000_000_000,
      },
    ],
  },
  {
    title: 'Weekend reading',
    orderKey: 'a2',
    pinned: false,
    locked: false,
    collapsed: false,
    color: 'purple',
    createdAt: 1_700_000_100_000,
    updatedAt: 1_700_000_100_000,
    tabs: [
      {
        url: 'https://www.paulgraham.com/greatwork.html',
        title: 'How to do great work',
        orderKey: 'b1',
        wasPinned: false,
        createdAt: 1_700_000_100_000,
      },
      {
        url: 'https://sive.rs/nowff',
        title: 'Now',
        orderKey: 'b2',
        wasPinned: false,
        createdAt: 1_700_000_100_000,
      },
    ],
  },
  {
    title: 'Project alpha',
    orderKey: 'a3',
    pinned: false,
    locked: true,
    collapsed: false,
    color: 'green',
    createdAt: 1_700_000_200_000,
    updatedAt: 1_700_000_200_000,
    tabs: [
      {
        url: 'https://github.com/code-sharad/stow/pull/13',
        title: 'Library shell: a quiet card catalogue',
        orderKey: 'c1',
        wasPinned: true,
        createdAt: 1_700_000_200_000,
      },
      {
        url: 'https://github.com/code-sharad/stow/pull/14',
        title: 'Release 0.2.0',
        orderKey: 'c2',
        wasPinned: false,
        createdAt: 1_700_000_200_000,
      },
    ],
  },
];

const backup = {
  app: 'stow',
  formatVersion: 2,
  exportedAt: new Date().toISOString(),
  settings,
  stacks,
};

// The window being stowed in screenshot 4. Playwright fulfills these URLs
// locally, so the tab keeps a real hostname without the capture needing network.
const liveTabs = [
  {
    url: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
    title: 'IndexedDB API',
  },
  {
    url: 'https://github.com/code-sharad/stow',
    title: 'Stow — a local-first tab shelf',
  },
  {
    url: 'https://www.figma.com/',
    title: 'Figma',
  },
];

const pageHtml = (title) =>
  `<!doctype html><html><head><title>${title}</title></head><body><h1>${title}</h1></body></html>`;

async function main() {
  await mkdir(output, { recursive: true });
  // A fresh profile keeps the library deterministic across captures.
  const profile = await mkdtemp(join(tmpdir(), 'stow-screenshots-'));
  const browser = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
    headless: false,
    viewport,
    args: [
      `--disable-extensions-except=${process.cwd()}/.output/chrome-mv3`,
      `--load-extension=${process.cwd()}/.output/chrome-mv3`,
    ],
  });
  try {
    await browser.route('**/*', async (route) => {
      const requestUrl = route.request().url();
      const live = liveTabs.find(
        (tab) => requestUrl === tab.url || requestUrl.startsWith(`${tab.url}/`),
      );
      if (!live) return route.continue();
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: pageHtml(live.title),
      });
    });

    const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
    const extensionId = new URL(worker.url()).host;
    await worker.evaluate((value) => chrome.storage.local.set({ settings: value }), settings);
    const page = await browser.newPage();
    await page.setViewportSize(viewport);
    const base = `chrome-extension://${extensionId}/library.html`;

    await page.goto(`${base}#/welcome`);
    await page.locator('.welcome h1').waitFor();
    await page.screenshot({ path: `${output}/1-welcome.png` });

    await page.goto(`${base}#/settings`);
    await page.locator('input[type="file"]').setInputFiles({
      name: 'stow-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    const apply = page.getByRole('button', { name: 'Apply' });
    await apply.waitFor();
    await apply.click();
    await page.goto(`${base}#/`);
    await page.waitForFunction(() => document.querySelectorAll('.stack-head').length === 3);
    const importToast = page.locator('.toast-close');
    if (await importToast.count()) await importToast.first().click();
    await page.screenshot({ path: `${output}/2-library.png` });

    await page.locator('.search-input').fill('design');
    await page.waitForFunction(() => document.querySelectorAll('.tab-row').length > 0);
    await page.screenshot({ path: `${output}/3-search.png` });

    await page.locator('.search-input').fill('');
    for (const tab of liveTabs) {
      const open = await browser.newPage();
      await open.goto(tab.url);
    }
    await page.bringToFront();
    await page.getByRole('button', { name: 'Stow this window' }).click();
    await page.locator('.toast-text', { hasText: /^Stowed / }).waitFor();
    await page.screenshot({ path: `${output}/4-stow-toast.png` });

    await page.goto(`${base}#/settings`);
    await page.locator('.settings-page, main').first().waitFor();
    await page.screenshot({ path: `${output}/5-settings.png` });

    console.log(`Wrote five screenshots to ${output}/`);
    const listing = await readFile('docs/STORE_LISTING.md', 'utf8');
    if (!listing.includes('1280×800')) throw new Error('STORE_LISTING screenshot section drifted');
  } finally {
    await browser.close();
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
