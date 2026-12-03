# Third-party source provenance

This inventory records sources identifiable from repository notices and asset
headers. It distinguishes imported assets from Tabular's own integration code.
Revisions were not recorded when these assets were added; they must not be
invented. See `THIRD_PARTY_LICENSES.md` for credits carried in desktop builds.

| Upstream source | Revision and source file | Destination | Use and credit |
| --- | --- | --- | --- |
| [QUDT](https://www.qudt.org/pages/HomePage.html) | Revision unknown; [GitHub avatar](https://avatars.githubusercontent.com/u/3856096?v=4) | `src/assets/qudt-avatar.jpg` | Quantity and unit icon; QUDT credit in `THIRD_PARTY_LICENSES.md`. Vocabulary data is loaded from QUDT at runtime, not copied into this repository. |
| [Coscine frontend](https://git.rwth-aachen.de/coscine/frontend/apps/ui/) | Revision unknown; `src/assets/svg/coscine_rgb.svg` upstream | `src/assets/coscine_rgb.svg` | Coscine icon; RWTH Aachen University copyright and MIT notice in `THIRD_PARTY_LICENSES.md`. |
| [Openclipart Matt icons](https://openclipart.org/) | Revision unknown; spreadsheet icon from the Matt icon theme by sixsixfive | `src/assets/matt-icons_text-x-office-generic-spreadsheet.svg` | Spreadsheet icon; original CC0 source header remains in the SVG and is noted in `THIRD_PARTY_LICENSES.md`. |
| [Openclipart form icon](https://openclipart.org/detail/26952/architetto----formulario-by-anonymous) | OCAL 0.18; “Architetto -- Formulario” | `src/assets/Architetto_--_Formulario.svg` | Form icon; original metadata credits Francesco Rollandin and the listed creator, Anonymous. The source metadata remains in the SVG and is noted in `THIRD_PARTY_LICENSES.md`. |
| [SHACL Graph Editor](https://github.com/ULB-Darmstadt/shacl-graph-editor) | `bb9d8707cc043a13e972e249a2ee5c1157985c57`; `src/app/AppShell.vue`, `src/shared/styles/global.scss`, `src/presentation/views/EditorView.vue`, `src/presentation/features/editor/components/EditorProfileSidebar.vue`, `src/presentation/features/editor/components/graph/ShapeNode.vue` | Historical adaptation in `src/styles.css`; former classic canvas in `src/App.jsx` was removed | The current node styling retains the card treatment derived from the initial visual design adaptation. Tabular's CSS was written for this app; no upstream Vue component or application logic was copied. ULB Darmstadt MIT notice remains in `THIRD_PARTY_LICENSES.md`, included in desktop and web builds. |
| [Coscine_Client](https://github.com/jyrkioraskari/Coscine_Client) | `1a2654b3a7b7340ec7009750a563140355348f15`; `src/coscineApi.js` (authorization, resource options, storage listing, download, path encoding), `src/main.jsx` (`downloadSearchFile` and resource/file selection) | `src/services/coscineDownload.js`, `src/vue/CoscineDownloadNode.vue`, `src/vue/workflowController.js` | Apache-2.0 adaptation for a Vue source node. The service routes, bearer authentication, and resource-relative paths are retained; Tabular publishes a browser `File` instead of clicking a download link. Credits in `THIRD_PARTY_LICENSES.md`, full licence in `COSCINE_CLIENT_LICENSE.txt`, both emitted into `dist/` and desktop packages. |

The Vue editor uses published Vue, Vue Flow, PrimeVue 4, and PrimeUIX themes
packages. Their versioned copyright notices and MIT permission text are in
`THIRD_PARTY_LICENSES.md`, which Vite also emits into `dist/` for web builds.
No upstream component source was copied into Tabular.

Visual references for the current palette: [NFDI4ING](https://nfdi4ing.de/),
[AEC in NFDI4ING](https://aec.nfdi4ing.de/), and
[NFDI4Objects](https://www.nfdi4objects.net/). Tabular uses its own CSS in
`src/styles.css` and `src/vue/styles.css`; no CSS, HTML, or image from these
sites was copied. The existing `src/assets/nfdi4ing_24.svg` logo is reused in
the Vue editor; its distribution terms remain part of the asset review below.

## Source records requiring maintainer review

The repository does not contain enough source and licence records to establish
the origin of `src/assets/250px-Rdf_logo.svg.png`, `RO-Crate.png`, `aims.png`,
`tabular-file-icon.png`, `tabular_schema.png`, `nfdi4ing_24.svg`, or
`rwth_caad_en_schwarz_grau_rgb.svg`. Their origin and distribution terms need
confirmation before a public release. `src/assets/python-logo.svg` appears to
be a locally drawn Python-themed icon, but its authorship should also be
confirmed. No upstream code was copied or adapted for the changes that created
this inventory.

The existing Coscine attribution lists MIT, but the upstream GitLab licence
page was unavailable during this review. A maintainer should verify its current
licence and the icon's source revision against the upstream project.
