# Use the visual workflow

Tabular opens with a Coscine workflow on the Flow editor. Use the toolbar to
start an empty workflow, load workflow JSON, save workflow JSON, switch between
English and German, or load an RO-Crate or Coscine template.

## Add and connect nodes

Filter the left palette by node name. Choose **Add** to place a node on the
canvas, or drag the palette button onto a specific position. Drag a node by its
header to move it. Select a node to reveal **Delete node** and, when a
compatible destination exists, **Connect to** in the palette.

You can also drag from a source handle on the right to a destination handle on
the left. Tabular checks whether that connection is supported. Connection
labels describe the data passed through the workflow.

Dragging a terminology concept or unit into a Column Descriptions field copies
a value into that field. Connecting **Terminology Service** or **Units** to
Column Descriptions also enables search suggestions.

## Save and load a workflow

**Export workflow** saves the canvas as a JSON file containing node settings
and entered text. It excludes loaded spreadsheet bytes. **Import workflow**
adds nodes and supported connections from a JSON file to the current canvas;
unknown node types and unsupported connections are skipped with a notice.
Imported Python code stays untrusted until you enable it on its node.

## Navigate the canvas

- Drag empty canvas space to pan.
- Scroll or use the canvas controls to zoom.
- Select a node and press <kbd>Delete</kbd> or <kbd>Backspace</kbd> to remove it.
  Typing in a field does not delete the node.
- Use **Connect to** and **Connect nodes** for keyboard access to connections.
- Choose **New workflow** to clear the canvas.

Some connections are protected while required by the workflow. Tabular displays
a notice when a protected connection cannot be removed.

## Choose the nodes you need

Start with the shortest path that produces your result. Add **Preview Tabular
Data** for inspection, **Terminology Service** and QUDT nodes for semantic
details, **Metadata Profile Search** for a specific application profile, and
**Coscine** when preparing a repository deposit. The **Python script** node
can process connected node data on the local server; see [Python
nodes](python-nodes.md).

---

[Documentation guide](README.md) · [Quick start](../README.md)
