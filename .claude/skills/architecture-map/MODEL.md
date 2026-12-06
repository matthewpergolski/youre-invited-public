# The model file

One JSON file. The page, the doc, and the README block are all made from it. `assets/example.json` is a small one to copy from.

```json
{
  "title": "Corner bookshop",
  "about": "One or two sentences on what the system is.",
  "views": [ ... ],
  "tables": [ ... ]
}
```

## A view

One drawing. A model has one or more; the first is the one the README shows.

| Field | What it is |
|---|---|
| `id`, `name` | The id is for the files; the name is on the page ("Today", "Planned"). |
| `from` | `"code"`: read from the code, so every part must name files that exist. `"plan"`: not built yet, so files are not asked for. |
| `note` | Optional. One or two sentences shown above the drawing. |
| `lanes` | The columns, left to right: `{ "id", "title", "cols" }`. `"cols": 2` makes a lane of two narrow boxes side by side. |
| `frames` | Optional. A dashed box round the parts of one deployed unit: `{ "id", "title", "lane" }`. |
| `parts` | The boxes. See below. Their order in the file is their order in the lane (in a two-column lane: left to right, then down). The order decides how the wires run, and whether they cross. |
| `wires` | What talks to what: `{ "from", "to", "label" }`. The label is optional and short. |
| `highlights` | Optional. Named groups of parts the page can light up: `{ "id", "name", "note", "parts": [ids] }`. The slices of a plan, or the path of one request. |

## A part

| Field | What it is |
|---|---|
| `id` | Short, unique in its view. |
| `lane` | The id of its lane. |
| `frame` | Optional: the id of its frame, which must be in the same lane. |
| `kind` | `"part"` (the default), `"person"`, or `"outside"` (a service that is not in the repo). A person and an outside service name no files. |
| `name` | On the box. 26 characters at most; shorter is better, and a narrow box cuts a long one. |
| `sub` | One line under the name. 44 characters at most. |
| `what` | What it is, in a sentence or two. Shown when the box is selected. |
| `knows` | Optional. What it knows, or must not know. |
| `swap` | Optional. Give it only when the part is built to be swapped, and say how. It gets the dashed amber outline. |
| `files` | The files or folders it stands for, from the repo's root. Needed for a `"part"` in a view that is `"from": "code"`. |
| `unsure` | Optional `true`: you could not be sure. The page shows a question mark. |
| `wide` | Optional `true` in a two-column lane: the box takes the whole row. |
| `then`, `thenLabel` | Optional. One more line in the detail, under a label of your choice ("After the refactor", "Today"). |

## Tables

Optional. Shown under the drawing, and in the doc: `{ "title", "tone", "head": [..], "rows": [[..], ..], "note" }`. `tone` is `"easy"`, `"hard"`, or left out; it only sets the colour of the card's top edge.

## What the check refuses

- A part of a from-the-code view that names no file, or a file that is not there.
- A wire with an end that is not a part, or that joins a part to itself. A wire's label that is not words.
- An id used twice; a lane or a frame that is named and does not exist; a part in a frame of another lane.
- An id that is not words (a number, an object); a lane with a number of columns other than one or two.
- A view with no part; a frame with no part; a highlight that names no part.
- A name or a line too long for its box; a view with more than 24 parts.
- Something that is not shaped like a model at all (a view that is not an object, parts that are not a list).
- One of the README's two markers in the model's own words.
- A value from the repo's local settings files (`.env` and the like) anywhere in the model: any value of 12 characters or more, and a value of 6 or more under a name that looks like a secret's (code, key, token, password). A plain word such as "production" is not counted.
