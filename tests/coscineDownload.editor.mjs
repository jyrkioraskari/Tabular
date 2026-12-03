// Run with a local Vite server and Playwright Chromium installed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const csv = new TextEncoder().encode('Name,Value\nµ,12\n' + 'x,99\n'.repeat(100));
const binary = Uint8Array.of(0, 255, 7, 42);
const requests = [];
let slowRoute;
let retryCount = 0;
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(error.message));

await page.route('**/coscine-api/**', async (route) => {
  const url = decodeURIComponent(route.request().url());
  requests.push(url);
  if (url.includes('/projects?')) return route.fulfill({ json: { data: [{ id: 'p', displayName: 'Project A' }] } });
  if (url.includes('/projects/p/resources?')) return route.fulfill({ json: { data: [{ id: 'r', displayName: 'Results' }] } });
  if (url.endsWith('/storage')) return route.fulfill({ json: { data: [{ path: 'runs/', type: 'folder' }] } });
  if (url.endsWith('/storage/runs')) return route.fulfill({ json: { data: [{ path: 'runs/Trial #1/', type: 'folder' }] } });
  if (url.endsWith('/storage/runs/Trial #1')) return route.fulfill({ json: { data: [
    'runs/Trial #1/µ data.csv', 'runs/Trial #1/binary.bin', 'runs/Trial #1/empty.dat',
    'runs/Trial #1/slow-A.bin', 'runs/Trial #1/fast-B.bin', 'runs/Trial #1/retry.bin',
  ].map((path) => ({ path, type: 'file' })) } });
  if (url.endsWith('/storage/runs/Trial #1/µ data.csv/content')) return route.fulfill({ body: Buffer.from(csv), contentType: 'text/csv' });
  if (url.endsWith('/storage/runs/Trial #1/binary.bin/content')) return route.fulfill({ body: Buffer.from(binary), contentType: 'application/octet-stream' });
  if (url.endsWith('/storage/runs/Trial #1/empty.dat/content')) return route.fulfill({ body: Buffer.alloc(0), contentType: 'application/octet-stream' });
  if (url.endsWith('/storage/runs/Trial #1/slow-A.bin/content')) { slowRoute = route; return; }
  if (url.endsWith('/storage/runs/Trial #1/fast-B.bin/content')) return route.fulfill({ body: Buffer.from([8, 9]) });
  if (url.endsWith('/storage/runs/Trial #1/retry.bin/content')) {
    retryCount += 1;
    return retryCount === 1 ? route.fulfill({ status: 503, body: 'Temporary failure' })
      : route.fulfill({ body: Buffer.from([5, 6]) });
  }
  return route.fulfill({ status: 404, json: { message: 'Fixture has no route' } });
});

try {
  await page.goto('http://127.0.0.1:5173/');
  await page.getByRole('button', { name: 'New workflow' }).click();
  await page.getByRole('button', { name: 'Coscine Download' }).click();
  const node = page.locator('.coscine-download-node');
  const heading = node.locator('.coscine-download-node__heading');
  await heading.click();
  assert.ok(await node.evaluate((element) => element.classList.contains('selected') &&
    getComputedStyle(element).boxShadow !== 'none'));
  const beforeDrag = await node.boundingBox();
  await page.mouse.move(beforeDrag.x + 95, beforeDrag.y + 32);
  await page.mouse.down();
  await page.mouse.move(beforeDrag.x + 195, beforeDrag.y + 92, { steps: 8 });
  await page.mouse.up();
  const afterDrag = await node.boundingBox();
  assert.ok(afterDrag.x > beforeDrag.x + 40 && afterDrag.y > beforeDrag.y + 20,
    'Coscine Download card moves when its heading is dragged');
  await node.getByLabel('Coscine API token').fill('fixture-token');
  await node.getByRole('button', { name: 'Load resources' }).click();
  await node.getByLabel('Resource').selectOption('p:r');
  await node.getByLabel('File').selectOption('runs/Trial #1/µ data.csv');
  await node.getByText('Ready: µ data.csv', { exact: false }).waitFor();
  const readFile = () => node.evaluate(async (element) => {
    const file = element.__vueParentComponent?.props?.data?.file;
    return file ? { name: file.name, size: file.size, type: file.type,
      bytes: Array.from(new Uint8Array(await file.arrayBuffer())) } : null;
  });
  assert.deepEqual((await readFile()).bytes, Array.from(csv));
  assert.equal(requests.filter((url) => url.endsWith('/content')).length, 1);
  await page.getByRole('button', { name: 'Preview Tabular Data' }).click();
  await page.locator('.coscine-download-node__heading').click();
  await page.getByLabel('Connect to').selectOption({ label: 'Preview Tabular Data 1' });
  await page.getByRole('button', { name: 'Connect nodes' }).click();
  const csvPreview = await page.locator('.preview-tabular-data-node').innerText();
  assert.match(csvPreview, /Name\s+Value/);
  assert.equal(requests.filter((url) => url.endsWith('/content')).length, 1);
  assert.deepEqual((await readFile()).bytes, Array.from(csv));

  const choose = async (path, name) => {
    await node.getByLabel('File').selectOption(path);
    await node.getByText(`Ready: ${name}`, { exact: false }).waitFor();
    return readFile();
  };
  assert.deepEqual(await choose('runs/Trial #1/binary.bin', 'binary.bin'),
    { name: 'binary.bin', size: 4, type: 'application/octet-stream', bytes: Array.from(binary) });
  assert.deepEqual(await choose('runs/Trial #1/empty.dat', 'empty.dat'),
    { name: 'empty.dat', size: 0, type: 'application/octet-stream', bytes: [] });
  await node.getByLabel('File').selectOption('runs/Trial #1/slow-A.bin');
  for (let attempt = 0; attempt < 20 && !slowRoute; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.ok(slowRoute, 'Slow file request reached the service');
  await node.getByLabel('File').selectOption('runs/Trial #1/fast-B.bin');
  await node.getByText('Ready: fast-B.bin', { exact: false }).waitFor();
  assert.deepEqual((await readFile()).bytes, [8, 9]);
  await slowRoute.fulfill({ body: Buffer.from([1, 2, 3]) }).catch(() => {});
  assert.deepEqual((await readFile()).bytes, [8, 9]);

  await node.getByLabel('File').selectOption('runs/Trial #1/retry.bin');
  await node.getByText('Temporary failure').waitFor();
  assert.equal(await readFile(), null);
  await node.getByRole('button', { name: 'Retry download' }).click();
  await node.getByText('Ready: retry.bin', { exact: false }).waitFor();
  assert.deepEqual((await readFile()).bytes, [5, 6]);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workflow' }).click();
  const download = await downloadPromise;
  const exportText = await (await import('node:fs/promises')).readFile(await download.path(), 'utf8');
  assert.ok(exportText.includes('runs/Trial #1/retry.bin'));
  assert.ok(!exportText.includes('fixture-token'));
  assert.ok(!exportText.includes('x,99'));
  assert.ok(!exportText.includes('SECRET_FILE_CONTENT'));
  await page.getByRole('button', { name: 'New workflow' }).click();
  const importInput = page.locator('input[type="file"][accept*="json"]');
  await importInput.setInputFiles({ name: 'workflow.json', mimeType: 'application/json', buffer: Buffer.from(exportText) });
  const restored = page.locator('.coscine-download-node');
  await restored.waitFor();
  assert.equal(await restored.getByLabel('Coscine API token').inputValue(), 'fixture-token');
  assert.deepEqual(await restored.evaluate((element) => ({
    path: element.__vueParentComponent?.props?.data?.locator?.path,
    file: element.__vueParentComponent?.props?.data?.file ?? null,
  })), { path: 'runs/Trial #1/retry.bin', file: null });
  await restored.getByRole('button', { name: 'Load resources' }).focus();
  await restored.getByRole('button', { name: 'Load resources' }).press('Enter');
  await restored.getByRole('button', { name: 'Download selected file' }).focus();
  await restored.getByRole('button', { name: 'Download selected file' }).press('Enter');
  await restored.getByText('Ready: retry.bin', { exact: false }).waitFor();
  await restored.getByRole('button', { name: 'Log out' }).focus();
  await restored.getByRole('button', { name: 'Log out' }).press('Enter');
  assert.equal(await restored.evaluate((element) => element.__vueParentComponent?.props?.data?.file ?? null), null);
  const diskPage = await browser.newPage();
  await diskPage.goto('http://127.0.0.1:5173/');
  await diskPage.getByRole('button', { name: 'New workflow' }).click();
  await diskPage.getByRole('button', { name: 'Tabular file' }).click();
  await diskPage.locator('.tabular-file-node__input').setInputFiles({
    name: 'µ data.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
  });
  await diskPage.getByRole('button', { name: 'Preview Tabular Data' }).click();
  await diskPage.locator('.tabular-file-node__header').click();
  await diskPage.getByLabel('Connect to').selectOption({ label: 'Preview Tabular Data 1' });
  await diskPage.getByRole('button', { name: 'Connect nodes' }).click();
  assert.equal(await diskPage.locator('.preview-tabular-data-node').innerText(), csvPreview);
  await diskPage.close();
  const sharedPage = await browser.newPage();
  await sharedPage.route('**/coscine-api/**', (route) => route.fulfill({ status: 404, json: { message: 'Fixture has no upload route' } }));
  await sharedPage.goto('http://127.0.0.1:5173/');
  await sharedPage.getByRole('button', { name: 'New workflow' }).click();
  await sharedPage.getByRole('button', { name: 'Coscine Upload', exact: true }).click();
  await sharedPage.getByRole('button', { name: 'Coscine Download' }).click();
  const uploadToken = sharedPage.locator('.coscine-node__input');
  const downloadToken = sharedPage.locator('.coscine-download-node input[type="password"]');
  await uploadToken.fill('from-upload');
  assert.equal(await downloadToken.inputValue(), 'from-upload');
  await downloadToken.fill('from-download');
  assert.equal(await uploadToken.inputValue(), 'from-download');
  await uploadToken.fill('');
  assert.equal(await downloadToken.inputValue(), '');
  await sharedPage.close();
  assert.deepEqual(browserErrors, []);
  console.log('Editor fixture passed: nested CSV and disk preview parity, late consumer, binary, empty, stale response, retry, export, reimport, and shared token.');
} finally {
  await browser.close();
}
