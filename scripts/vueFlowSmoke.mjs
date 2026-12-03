import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const vueWarnings = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('[Vue warn]')) vueWarnings.push(message.text());
  });
  await page.goto(process.env.TABULAR_BASE_URL || 'http://127.0.0.1:4173/');
  await page.locator('.vue-flow__node').first().waitFor();

  assert.equal(await page.locator('.vue-flow__node').count(), 9);
  assert.equal(await page.locator('.vue-editor__toolbar-separator').count(), 1);
  assert.equal(await page.locator('.vue-editor__template-button img').count(), 2);
  await page.locator('.tabular-file-node input[type="file"]').first().setInputFiles({
    name: 'sample.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Temperature,Pressure\n21,101\n22,102\n'),
  });
  await page.getByText('21', { exact: true }).first().waitFor();
  assert.match(await page.locator('.preview-tabular-data-node').first().innerText(), /21\s+101/);
  assert.match(await page.locator('.column-description-node').first().innerText(), /Temperature/);
  const column = page.locator('.column-description-node').first();
  await column.getByRole('textbox', { name: /Temperature column 1 description/ }).fill('Ambient temperature');
  await column.getByRole('textbox', { name: /Temperature column 1 unit/ }).fill('K');
  await column.getByRole('button', { name: 'Review column Temperature' }).click();
  assert.match(await column.getByRole('region', { name: 'Review Temperature' }).innerText(), /Ambient temperature/);
  await column.getByRole('button', { name: 'Generate code' }).click();
  assert.ok((await column.getByRole('textbox', { name: 'Group code' }).inputValue()).length >= 12);
  await column.getByRole('checkbox', { name: 'Remember column annotations in this browser' }).check();
  assert.equal(await column.getByRole('checkbox', { name: 'Remember column annotations in this browser' }).isChecked(), true);

  await page.getByRole('button', { name: 'Add Tabular file' }).click();
  await page.getByRole('button', { name: 'Add Preview Tabular Data' }).click();
  await page.locator('.vue-flow__node[data-id="node-10"]').click({ position: { x: 40, y: 12 } });
  assert.equal(await page.locator('.vue-editor__selected-node').count(), 1);
  assert.match(await page.locator('.vue-flow__node[data-id="node-10"]').getAttribute('class'), /\bselected\b/);
  await page.locator('#connection-target').selectOption('node-11');
  await page.getByRole('button', { name: 'Connect nodes' }).click();
  await page.locator('.vue-flow__edge').nth(8).waitFor();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workflow' }).click();
  const download = await downloadPromise;
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(exported.nodes.length, 11);
  assert.equal(exported.edges.length, 9);
  assert.equal(JSON.stringify(exported).includes('21,101'), false);
  const exportedColumn = exported.nodes.find((node) => node.type === 'columnDescription');
  assert.equal(exportedColumn.data.fields[0].description, 'Ambient temperature');
  assert.equal(exportedColumn.data.fields[0].unit, 'K');

  await page.locator('.vue-flow__edge-interaction').first().click({ force: true });
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.vue-flow__node').count(), 11);
  assert.equal(await page.locator('.vue-flow__edge').count(), 8);

  await page.getByRole('button', { name: 'Coscine workflow' }).click();
  await page.locator('input[aria-label="Choose Tabular workflow JSON"]').setInputFiles({
    name: 'workflow.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await page.locator('.vue-flow__node').nth(19).waitFor();
  await page.locator('.vue-flow__edge').nth(16).waitFor();
  assert.equal(await page.locator('.vue-flow__edge').count(), 17);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await page.getByRole('button', { name: 'Tabellendatei auswählen' }).first().waitFor();
  assert.equal(await page.locator('shacl-form').first().getAttribute('data-language'), 'de');
  assert.equal(await page.locator('.vue-flow__minimap').count(), 0);
  await page.getByRole('button', { name: 'Neuer Workflow' }).click();
  assert.equal(await page.locator('.vue-flow__node').count(), 0);
  await page.getByRole('button', { name: 'Hinzufügen: Tabular file' }).click();
  await page.locator('.vue-flow__node').first().waitFor();
  assert.equal(await page.locator('.vue-editor__inspector').count(), 0);
  await page.getByRole('button', { name: 'Neuer Workflow' }).click();
  const paletteNode = page.getByRole('button', { name: 'Hinzufügen: Tabular file' });
  assert.equal(await paletteNode.getAttribute('draggable'), 'true');
  await paletteNode.dragTo(page.locator('#vue-canvas'), { targetPosition: { x: 500, y: 300 } });
  const draggedNode = page.locator('.vue-flow__node').first();
  await draggedNode.waitFor();
  const beforeMove = await draggedNode.boundingBox();
  const header = await draggedNode.locator('.tabular-file-node__header').boundingBox();
  await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2);
  await page.mouse.down();
  await page.mouse.move(header.x + header.width / 2 + 140, header.y + header.height / 2 + 90, { steps: 10 });
  await page.mouse.up();
  const afterMove = await draggedNode.boundingBox();
  assert.ok(afterMove.x > beforeMove.x + 60);
  await draggedNode.click({ position: { x: 30, y: 12 } });
  await page.locator('#node-search').fill('abc');
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator('.vue-flow__node').count(), 1);
  await draggedNode.click({ position: { x: 30, y: 12 } });
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.vue-flow__node').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(vueWarnings, []);
  console.log('Vue Flow workflow smoke test passed.');
} finally {
  await browser.close();
}
