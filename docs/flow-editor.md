# Tabular Flow editor

Run `npm run dev` and open `/`. The editor displays the full Tabular startup workflow on a
Vue Flow canvas. The left panel can add every compiled-in node type. Use the
toolbar to start an empty workflow, switch language, import or export workflow
JSON, and choose the RO-Crate or Coscine workflow template.

Drag a node from the left panel onto the canvas to place it, or click its Add
button. Drag an existing node by its header to move it. Select a node and press
Delete or Backspace to remove it; typing in a field does not delete the node.

Table loading and preview, column annotation, terminology,
quantity and unit lookup, metadata forms and profile search, RO-Crate export,
Coscine upload, Python, and n8n actions run through the Vue workflow controller
and shared services. Vue Flow owns the canvas interaction and renders all node
controls. The controller applies node and edge changes through the existing
connection and data propagation rules.

Select a node to show its connect and delete controls in the left panel. To
connect nodes without dragging, select the source node, choose a compatible
destination in **Connect to**, and choose **Connect nodes**. Vue Flow also
supports clicking the source and destination handles on the canvas.

EN/DE updates the editor guidance and node prompts. New language-tagged metadata
values default to the selected language; existing values keep their original
language tag when switching the interface language.

Loaded spreadsheet bytes are excluded from exported JSON files. Imported
Python code remains untrusted until explicitly enabled on its node.

The Vue shell uses Vue 3, Vue Flow 2, and PrimeVue 4 components. Its palette
combines the dark blue and warm surfaces seen on NFDI4Objects with the coral
accent and spacious panels seen on AEC in NFDI4ING. The existing NFDI4ING
logo is reused from Tabular's asset folder. These sites are visual references;
their CSS, HTML, and images were not copied.

For a browser smoke check, run `npm run build`, start `npm run serve` in a
separate terminal, install the Playwright Chromium browser with
`npx playwright install chromium`, then run `node scripts/vueFlowSmoke.mjs`.
