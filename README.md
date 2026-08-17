# Road Nodes

Road Nodes is a visual directed graph editor that runs in the browser. It lets you place nodes and curved edges over a map or floor plan, test routes with the A* algorithm, and export your graph as JSON or GeoJSON.

## Features

- Create nodes and directed or bidirectional edges
- Add draggable curve control points to edges
- Edit node and edge properties through a visual interface
- Preview cost-based A* routes
- Detect disconnected nodes, missing endpoints, and duplicate IDs
- Upload a background image, zoom, and pan around the canvas
- Undo and redo changes
- Export projects as `graph.json` or GeoJSON
- Automatically save projects in the browser using IndexedDB

## Tech Stack

- React 18
- TypeScript
- Vite
- SVG
- IndexedDB

## Installation

Make sure a recent version of Node.js and npm is installed on your computer.

```bash
git clone <repository-url>
cd road-nodes
npm install
npm run dev
```

Open the local URL shown in the terminal.

## Production Build

```bash
npm run build
npm run preview
```

The production files are generated in the `dist/` directory.

## Usage

1. Optionally, upload a background image from the toolbar on the left.
2. Select the node tool and click the canvas to create nodes.
3. Select the edge tool, then click the source and destination nodes. Use the button at the bottom of the canvas to choose whether new edges are directed or bidirectional.
4. Double-click an edge to add a curve control point. Drag the point to adjust the curve or double-click it to remove it.
5. Use the panel on the right to edit node and edge types, cost, distance, speed, and active state.
6. Select a start and destination node in the A* panel to preview a route.
7. Use `Save` to download an editable project file or `GeoJSON` to download an interoperable export.

Changes are automatically stored in the browser's IndexedDB database and restored the next time the app is opened. Browser data can be deleted, so important projects should also be backed up as files using the `Save` button.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `V` | Select and move |
| `N` | Add a node |
| `E` | Draw an edge |
| `H` | Pan the canvas |
| `Delete` / `Backspace` | Delete the selected item |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` or `Ctrl/Cmd + Y` | Redo |

## Data Model

The `graph.json` format preserves node semantics and application-specific edge properties without data loss. The `points` array of an edge contains only its intermediate control points; its start and end coordinates come from the connected nodes. During GeoJSON export, these points are combined into a complete `LineString`.

```json
{
  "version": 1,
  "name": "Example graph",
  "canvas": { "width": 1600, "height": 900 },
  "nodes": [
    { "id": "n1", "position": [423, 810], "type": "junction" }
  ],
  "edges": [
    {
      "id": "e1",
      "from": "n1",
      "to": "n2",
      "directed": true,
      "points": [[450, 830]],
      "type": "road",
      "distance": 12.5,
      "cost": 12.5,
      "speed": 50,
      "active": true
    }
  ]
}
```

> [!NOTE]
> Canvas coordinates are pixel-based. Coordinates in the GeoJSON export are not automatically converted to real-world latitude and longitude values.
