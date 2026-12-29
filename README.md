# Styled List for Editor.js

**English** · [Русский](https://github.com/webdevmurad/editorjs-styled-list/blob/main/README.ru.md)

[![npm](https://img.shields.io/npm/v/editorjs-styled-list)](https://www.npmjs.com/package/editorjs-styled-list)
[![Tests](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/webdevmurad/editorjs-styled-list/blob/main/LICENSE)

Change the color and size of an entire list, including its bullets or numbers. New items inherit the same style. The plugin supports flat lists, inline formatting and read-only mode.

**[Try the demo](https://webdevmurad.github.io/editorjs-styled-list/?lang=en)** · [Installation](#installation) · [Data format](#data-format)

![Three lists with different colors and sizes next to the saved Editor.js JSON](https://raw.githubusercontent.com/webdevmurad/editorjs-styled-list/main/assets/demo-en.png)

## Installation

Use a bundler that supports ES modules and CSS. Editor.js is a peer dependency. Import the stylesheet once.

```sh
npm install @editorjs/editorjs@2.31.7 editorjs-styled-list@1.0.1
```

```html
<div id="editorjs"></div>
```

```js
import EditorJS from '@editorjs/editorjs'
import { ListPlugin } from 'editorjs-styled-list'
import 'editorjs-styled-list/style.css'

const editor = new EditorJS({
  holder: 'editorjs',
  tools: {
    list: {
      class: ListPlugin,
      inlineToolbar: ['bold', 'italic', 'link'],
      config: { language: 'en', placeholder: 'List item' },
    },
  },
  data: {
    blocks: [{
      type: 'list',
      data: {
        style: 'ordered',
        color: 'green',
        size: 'big',
        items: ['Plan the trip', 'Book the ferry'],
      },
    }],
  },
})
```

To install from a release archive, download the `.tgz` from [GitHub Releases](https://github.com/webdevmurad/editorjs-styled-list/releases) and replace the package name in the install command with the path to the archive.

## Editing

Choose **Styled List** from the Editor.js toolbox. Open the six-dot block menu to switch list type, color or size. The extra toolbar and JSON inspector in the demo belong to the example app.

- Enter splits an item. On an empty final item it starts a paragraph.
- Shift+Enter inserts a line break inside an item. Splitting bold text keeps the caret in the bold run.
- Paste multiple lines or HTML list items to add rows at the selection. Nested pasted lists become a flat sequence.
- Ctrl+Z (⌘Z) undoes edits in the current list. Use Ctrl+Y or Ctrl+Shift+Z (⇧⌘Z) to redo. Each mounted list keeps up to 50 changes. Replacing a block or reloading the document resets its history.
- Backspace at the start of an item joins it to the previous one. Delete at the end joins the next item.
- Set `config.language` to `en` or `ru` for the settings menu. It defaults to the document language, with English as fallback. Use `config.placeholder` to change the empty item hint.

### Colors and links

Set `color-scheme: dark` on a dark editor, or `color-scheme: light dark` if its background follows system preferences. Browsers supporting `light-dark()` adjust all three colors for both text and markers. Saved color names stay the same. Relative links such as `../guide`, `docs/start`, `?lang=en` and `#intro` keep their original destinations.

## Data format

The block below shows the fields from `await editor.save()` without the Editor.js block ID.

```json
{
  "type": "list",
  "data": {
    "style": "ordered",
    "color": "green",
    "size": "big",
    "classColor": "cdxColorGreen",
    "classSize": "cdxFontSizeBig",
    "items": ["Plan the trip", "Book the ferry"]
  }
}
```

| Field | Values | Default |
| --- | --- | --- |
| style | ordered, unordered | unordered |
| color | black, orange, green | black |
| size | default (1rem), big (1.25rem) | default |
| items | Array of inline HTML strings | One empty item |

The tool derives `classColor` and `classSize` from the settings. It also reads these legacy classes when explicit settings are missing. TypeScript exports include `ListInput`, `ListData` and `ListPluginConfig`.

### Moving existing lists

Keep the tool key `list` for documents that already use it. Flat Editor.js List 2.x entries with a string `content` and no children are accepted. Saving converts them to strings. Custom numbering, start values and metadata are not preserved. Nested lists and checklists are unsupported. Keep a backup and call `readListItems(block.data)` on each list before importing to catch unsupported structures. The function throws a TypeError for nested or checklist data.

## Development

Use Node.js 22.12+ on the 22.x line or Node.js 24. Run `npm ci`, then `npm run dev` to open the [local demo](http://127.0.0.1:5174/?lang=en). Reloading resets the demo.

- `npm test` runs the browser tests in installed Chrome. For Playwright browsers, run `npx playwright-core install chromium firefox webkit` and select one via the `BROWSER` environment variable.
- `npm run build` checks TypeScript and creates the library in `dist/` and demo in `dist-demo/`.
- `npm run check:size` compares production Vite builds of Editor.js with and without Styled List. It compresses each JS and CSS file separately at gzip level 9 and fails if the increase exceeds 5,120 bytes (5 KiB). GitHub Actions runs this check on pushes, pull requests and releases.
- `npm run pack:release` builds an npm archive in `artifacts/`, installs it in a temporary project and checks JavaScript, CSS and TypeScript exports.

[MIT](LICENSE) © webdevmurad
