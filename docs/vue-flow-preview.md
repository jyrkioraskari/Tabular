# Tabular Flow editor

Run `npm run dev` and open `/vue.html`, or choose **Tabular Flow editor** in the
main editor header. The editor displays the full Tabular startup workflow on a
Vue Flow canvas. The left panel can add every compiled-in node type. Use the
toolbar to start an empty workflow, switch language, import or export workflow
JSON, and choose the RO-Crate or Coscine workflow template.

Drag a node from the left panel onto the canvas to place it, or click its Add
button. Drag an existing node by its header to move it. Select a node and press
Delete or Backspace to remove it; typing in a field does not delete the node.

The node controls are the same components as in the main editor during this
migration stage. Table loading and preview, column annotation, terminology,
quantity and unit lookup, metadata forms and profile search, RO-Crate export,
Coscine upload, Python, and n8n actions run through the existing Tabular
workflow controller and services. Vue Flow owns the canvas interaction and
renders the node controls through a React bridge. The bridge forwards node and
edge changes to the same connection and data propagation rules used by the
main editor. This keeps the outputs equivalent while each node interface is
replaced with a Vue component in later changes.

Select a node to show its connect and delete controls in the left panel. To
connect nodes without dragging, select the source node, choose a compatible
destination in **Connect to**, and choose **Connect nodes**. Vue Flow also
supports clicking the source and destination handles on the canvas.

EN/DE updates the editor guidance and node prompts. New language-tagged metadata
values default to the selected language; existing values keep their original
language tag when switching the interface language.

The two editors do not share in-memory state. Export and import JSON to move a
workflow between them; loaded spreadsheet bytes are excluded from JSON files.
Imported Python code remains untrusted until explicitly enabled on its node.

The Vue shell uses Vue 3, Vue Flow 2, and PrimeVue 4 components. Its palette
combines the dark blue and warm surfaces seen on NFDI4Objects with the coral
accent and spacious panels seen on AEC in NFDI4ING. The existing NFDI4ING
logo is reused from Tabular's asset folder. These sites are visual references;
their CSS, HTML, and images were not copied.

For a browser smoke check, run `npm run build`, start `npm run serve` in a
separate terminal, install the Playwright Chromium browser with
`npx playwright install chromium`, then run `node scripts/vueFlowSmoke.mjs`.
