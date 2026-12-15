# GrowMap

A personal visual system for organizing projects, ideas, knowledge and
notes — boxes you connect into a graph, with board / tree / timeline /
slide views on top of the same data. Neo-brutalist "paper-and-ink"
look. No backend: everything lives in the browser's localStorage,
with JSON export/import for backups and moving between devices.

## Running it locally

Because the app is built from ES modules (`import`/`export`), it must
be served over `http://` — opening `index.html` directly via
`file://` will be blocked by the browser. Any static file server
works, for example:

```bash
cd growmap
python3 -m http.server 8000
# then open http://localhost:8000
```

or with Node:

```bash
npx serve .
```

## Deploying it

This is a fully static site — `index.html`, `css/`, `js/`. Drag the
folder into Netlify, run `vercel deploy`, push it to a GitHub repo and
turn on GitHub Pages, or upload it to any static host / your own
server. Nothing to build, nothing to configure.

## How the code is organized

```
index.html            App shell: topbar, workspace, all modals, CSS + JS includes
css/
  tokens.css           Every colour / font / spacing value — re-theme from here
  base.css              Reset + generic element defaults
  layout.css             App shell layout (topbar, canvas viewport, toolbar)
  components.css          Buttons, boxes, tags, modals, form fields
  views.css                Board / tree / timeline / slide / search styling
  animations.css            The pull-down reveal and other motion
js/
  utils.js              Generic helpers, no app knowledge (id gen, dom helper, files)
  model.js               Data shapes: Project / Box / Connection + seed data
  storage.js               localStorage load/save, export, import
  history.js                Undo/redo snapshot stack
  store.js                   Single source of truth + all data actions (pub/sub)
  canvas.js                   Pan / zoom / box drag / rubber-band select
  connections.js                Draws + updates the SVG lines between boxes
  boxRender.js                   Renders box elements in the graph view
  boxEditor.js                    The box detail modal (all box content editing)
  selection.js                     Merge/Connect + Delete button wiring
  minimap.js                        The small overview map, bottom-right
  search.js                          In-project filter + global search modal
  topbar.js                           Project tabs + new-project modal
  toolbar.js                           Add box, undo/redo, zoom, filters, export/import
  views/
    viewBoard.js                       Kanban-by-status view
    viewTree.js                         Hierarchical view of the connection graph
    viewTimeline.js                      Chronological view
    viewSlide.js                          Presentation / slide view
  main.js                               Wires every module together, owns render()
```

### Why it's split up this way

Each file owns one concern and mostly talks to `store.js`, not to each
other directly — so you can edit, say, `css/components.css` to change
how a box looks, or `js/views/viewBoard.js` to change the board layout,
without anything else breaking. The rules of thumb used throughout:

* **All data changes go through `store.js`.** Nothing else mutates
`projects` / `boxes` / `connections` directly, so undo/redo and
autosave always stay correct no matter which UI triggered a change.
* **CSS tokens live in one file.** Colours, fonts, spacing and shadows
are all CSS custom properties in `css/tokens.css`. Change the look of
the whole app by editing values there instead of hunting through
component files.
* **Each view module renders itself from store data.** `viewBoard.js`,
`viewTree.js`, `viewTimeline.js` and `viewSlide.js` (plus the graph
view, rendered by `boxRender.js` + `connections.js`) all read the
same `projects` / `boxes` / `connections`, so adding a new view means
adding a new file, not touching the existing ones.
* **`main.js` is the only file that imports everything.** If you add a
new module, wire it up there — other modules shouldn't need to know
it exists.

## Data model

```js
Project   { id, name, color, createdAt, updatedAt }
Box       { id, projectId, title, type, status, starred, tags\\\\\\\[],
            text, checklist\\\\\\\[{id,text,done}], links\\\\\\\[{id,label,url}],
            images\\\\\\\[{id,name,dataUrl}], files\\\\\\\[{id,name,dataUrl,size}],
            position{x,y}, size{w,h}, collapsed, createdAt, updatedAt }
Connection{ id, projectId, fromId, toId, type, label, createdAt }
```

Connections are pure data — two box ids and a type. The graph view's
lines are just a rendering of that data, recomputed from each box's
current `position` on every render, which is why a line always
follows its box when the box moves (see `connections.js`).

## Known limits (first version, by design)

* Images/files are stored as base64 data URLs inside localStorage,
which most browsers cap around 5–10MB total — fine for a handful of
images, not for a large media library. Export regularly as a backup.
* The tree view infers hierarchy from the connection graph (oldest box
in each connected group becomes the root) since "Merge/Connect" makes
a generic relationship, not an explicit parent/child link.
* Everything is single-user, single-browser, until you export/import a
backup file to move it elsewhere.

