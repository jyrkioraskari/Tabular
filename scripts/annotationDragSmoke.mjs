import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const unitRdf = `@prefix qudt: <http://qudt.org/schema/qudt/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<http://qudt.org/vocab/unit/K> a qudt:Unit ; rdfs:label "Kelvin"@en ; qudt:hasQuantityKind <http://qudt.org/vocab/quantitykind/Temperature> .`;
const terminologyResult = { elements: [{ iri: 'https://example.org/temperature', label: ['Temperature'], ontologyId: ['test'], definition: ['Degree of hotness'] }], totalElements: 1 };

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/qudt/**', (route) => route.fulfill({ status: 200, contentType: 'text/turtle', body: unitRdf }));
  await page.route('https://api.terminology.tib.eu/api/v2/entities?*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(terminologyResult) }));
  await page.goto(process.env.TABULAR_BASE_URL || 'http://127.0.0.1:5173/');
  await page.locator('.vue-flow__node').first().waitFor();
  await page.locator('.tabular-file-node input[type="file"]').first().setInputFiles({
    name: 'sample.csv', mimeType: 'text/csv', buffer: Buffer.from('Temperature,Pressure\n21,101\n22,102\n'),
  });
  const column = page.locator('.column-description-node').first();
  const description = column.getByRole('textbox', { name: /Temperature column 1 description/ });
  const unit = column.getByRole('textbox', { name: /Temperature column 1 unit/ });
  await description.waitFor();
  const terminology = page.locator('.terminology-node').first();
  await terminology.getByRole('searchbox').fill('temperature');
  await terminology.getByRole('button', { name: 'Search', exact: true }).click();
  const termButton = terminology.locator('.terminology-node__result-button').first();
  await termButton.waitFor();
  assert.equal(await termButton.getAttribute('draggable'), 'true');
  await termButton.dragTo(description);
  assert.equal(await description.inputValue(), 'Temperature');
  assert.equal(await description.getAttribute('title'), 'https://example.org/temperature');
  const unitButton = page.locator('.unit-node__item-button').first();
  await unitButton.waitFor();
  assert.equal(await unitButton.getAttribute('draggable'), 'true');
  await unitButton.dragTo(unit);
  assert.equal(await unit.inputValue(), 'Kelvin');
  assert.equal(await unit.getAttribute('title'), 'http://qudt.org/vocab/unit/K');
  assert.deepEqual(errors, []);
  console.log('Annotation drag-and-drop smoke test passed.');
} finally { await browser.close(); }
