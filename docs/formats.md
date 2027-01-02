# File formats

`src/formats` converts documents to and from text. It needs no browser and never touches a session,
so a failed conversion cannot damage the open document.

```ts
import { jsonCodec, markdownCodec } from 'brain-tornado';

const decoded = markdownCodec.decode(source, { fallbackTitle: 'notes' });
if (decoded.ok) session.load(decoded.document.toData());
for (const { severity, message, line } of decoded.diagnostics) console.log(severity, line, message);

const encoded = jsonCodec.encode(session.document);
if (encoded.ok) await writeFile(encoded.text);
```

Programs without a browser import the same from [`brain-tornado/headless`](embedding.md#without-a-browser).

```mermaid
flowchart LR
    Text[Text] -->|decode| Parse[Read the format]
    Parse --> Rules[Check all rules<br/>of a document]
    Rules -->|"ok, with warnings"| Document[Document]
    Parse -->|error| Diagnostics[Diagnostics]
    Rules -->|error| Diagnostics
    Document -->|encode| Text2["Text, with warnings"]
```

Both formats implement the same small interface, and so can [your own](development.md#add-a-file-format):

<!-- source: src/formats/codec.ts -->

```ts
export interface DocumentCodec {
  /** Reads untrusted text. The resulting document is valid and within the default limits. */
  decode(source: string, options?: DecodeOptions): DecodeResult;
  encode(document: DocumentSnapshot): EncodeResult;
}
```

An **error** means that there is no result. A **warning** means that the result differs from the
source, and says how. Each kind of warning is reported once, with the first line it applies to.

| Format   | Use            | Keeps                                              |
| -------- | -------------- | -------------------------------------------------- |
| JSON     | Save and open  | Everything in the document                         |
| Markdown | Exchange       | Titles, notes, hierarchy, order and references     |
| SVG      | Export picture | The drawing; see [editor.md](editor.md#svg-export) |

Selection, zoom, collapsed branches, filter and undo history belong to the view or session and are in no file.

## JSON

The application saves this format with the ending `.braintornado`, and the media type
`application/vnd.braintornado+json`. It also opens files with the ending `.json`, which it wrote until version 0.3.0. The
content is the same.

The native format, version 1, is UTF-8 text with this structure:

```json
{
  "schemaVersion": 1,
  "documentId": "doc-1",
  "rootId": "root",
  "presentation": { "layout": "right" },
  "nodes": {
    "root": { "id": "root", "title": "Product ideas", "children": ["a"] },
    "a": {
      "id": "a",
      "title": "Architecture",
      "notes": "Keep it independent of the UI.",
      "references": [{ "toId": "root", "arrows": "end", "label": "part of" }],
      "metadata": { "color": "red" },
      "children": []
    }
  }
}
```

| Field                | Required | Meaning                                                                                                                 |
| -------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`      | Yes      | Always 1. A file with another version is refused, never guessed at                                                      |
| `documentId`         | Yes      | Identifies the document, for host applications                                                                          |
| `rootId`             | Yes      | ID of the root idea                                                                                                     |
| `presentation`       | No       | JSON object for appearance settings. Kept, but not used yet                                                             |
| `nodes`              | Yes      | All ideas by ID                                                                                                         |
| `nodes.*.id`         | Yes      | The same as the key                                                                                                     |
| `nodes.*.title`      | Yes      | Plain text, may be empty and have several lines                                                                         |
| `nodes.*.notes`      | No       | Plain text                                                                                                              |
| `nodes.*.metadata`   | No       | JSON object for additional data of other programs. Kept, but not used                                                   |
| `nodes.*.references` | No       | References that start here: `toId` is the other idea, `arrows` is `none`, `end` or `both`, and `label` is optional text |
| `nodes.*.children`   | Yes      | IDs of the children in order. This alone defines the hierarchy                                                          |

- **Unknown fields are refused**, so that nothing is lost without notice when the file is saved again.
  Additional data belongs in `metadata`.
- The ideas must form one tree: every idea except the root is the child of exactly one other.
- A reference leads to another idea of the same document, and there is at most one between two ideas.
- The [limits](core.md#limits) of the engine apply.
- The same document always gives the same text, with fields and ideas in a fixed order.
- If a key occurs twice in an object, the last one counts. That is how JSON is read in browsers.

## Markdown

Markdown is for exchange, not for saving: it has no place for IDs, `metadata` and `presentation`.
Exporting warns when a document has `metadata` or `presentation`. IDs are new after each import.

### Export

```md
# Product ideas

> Notes of the root

- Architecture
  > Notes may have several lines
  >
  > - and may look like Markdown
  - Core engine
- Delivery
```

The picture and the outline above have the same structure:

```mermaid
flowchart LR
    P["Product ideas<br/>with notes"] --- A["Architecture<br/>with notes"]
    P --- D[Delivery]
    A --- C[Core engine]
```

The root is the heading and all other ideas are a nested list, because headings have only six levels.
Notes are block quotes, which can hold any text without being mistaken for ideas. A title with
several lines uses backslash line breaks. Characters that Markdown would read as markup are escaped.

**References** become links in a section at the end. The ideas they join get a mark to which the links lead, so
they can be clicked in programs that show Markdown:

```md
# Garden

- <a id="idea-1"></a>Herbs
- Money
  - <a id="idea-2"></a>Small yearly fee

## References

- [Herbs](#idea-1) → [Small yearly fee](#idea-2): paid from
```

The sign tells the arrows: `→` for one, `↔` for both ends, and `–` for none. A label follows after a colon. Only ideas with references get a mark, so
other documents look as before. Some web pages, for example those that remove HTML, show the links but do not jump.

An exported file gives the same titles, notes, hierarchy, order and references when it is imported again, with
two exceptions: line breaks in notes become `\n`, and the character U+0000 is replaced. Export is limited to 1,000 levels.

### Import

Import reads CommonMark with tables and strikethrough.

| Source                                           | Result                                                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| First top-level heading                          | Root. Without one, the root gets the name of the file, with a warning                        |
| Further top-level headings                       | Children of the root, with a warning                                                         |
| Other headings                                   | Children of the closest heading before them with a lower level; skipped levels do not matter |
| List items                                       | Children of the item or heading around them. Their first paragraph is the title              |
| Numbered lists                                   | Order is kept, numbers are not, with a warning                                               |
| Paragraphs                                       | Notes of the idea around them, as Markdown source                                            |
| Text after a list                                | Also notes of the idea around it, with a warning because the position changes                |
| A block quote as the only text of an idea        | Its notes, without the quote marks                                                           |
| Code blocks, tables, HTML, several quotes        | Notes, as Markdown source, with a warning except for quotes                                  |
| Front matter                                     | Notes of the root, with a warning                                                            |
| Separator lines                                  | Left out, with a warning                                                                     |
| Bold, italic, strikethrough and code in titles   | Plain text, with a warning                                                                   |
| Links and images in titles                       | `text (address)`, with a warning                                                             |
| Link definitions, and links in titles using them | Kept as source, not connected                                                                |
| Task boxes                                       | Stay in the title as `[ ]` or `[x]`, and are task boxes again after export                   |
| HTML within a title                              | Plain text                                                                                   |
| A last section "References" as in the export     | References. If anything else is in the section, it is read like every other section          |
| Marks as in the export                           | Left out of the title                                                                        |
| References to a missing idea, or twice           | Left out, with a warning                                                                     |
| Empty file                                       | A document with only the root                                                                |

A file that is nested too deeply is refused. The limit depends on the browser and is above 1,000 list
levels in those tested.

## Untrusted files

Files are only ever read as data. Text from them is written to the page as text, never as HTML, and
links are not made clickable. Files are checked completely before they replace the open document.
