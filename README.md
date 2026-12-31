# Styled List for Editor.js

**English** · [Русский](https://github.com/webdevmurad/editorjs-styled-list/blob/main/README.ru.md)

[![npm](https://img.shields.io/npm/v/editorjs-styled-list)](https://www.npmjs.com/package/editorjs-styled-list)
[![Tests](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/webdevmurad/editorjs-styled-list/actions/workflows/test.yml)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/webdevmurad/editorjs-styled-list/blob/main/LICENSE)

Change the color and size of an entire list, including its bullets or numbers. New items inherit the same style. The plugin supports flat lists, inline formatting and read-only mode.

**[Try the demo](https://webdevmurad.github.io/editorjs-styled-list/?lang=en)** · [Installation](#installation) · [Configuration](#configuration) · [Data format](#data-format)

![Three lists with different colors and sizes next to the saved Editor.js JSON](https://raw.githubusercontent.com/webdevmurad/editorjs-styled-list/main/assets/demo-en.png)

## Installation

Use a bundler that supports ES modules and CSS. Editor.js is a peer dependency. Import the stylesheet once.

```sh
npm install @editorjs/editorjs@2.31.7 editorjs-styled-list@1.1.0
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

## Configuration

Version **1.1.0** adds six optional settings and eight CSS variables. Try them in the **Settings** tab of the [demo](https://webdevmurad.github.io/editorjs-styled-list/?lang=en). To keep the **1.0.1** defaults, omit the new options and CSS overrides. Existing documents need no migration.

Replace the `list` entry in `tools` with this example. Add a new list to get a large, black numbered list. The green option appears first in the color menu.

```js
list: {
  class: ListPlugin,
  inlineToolbar: true,
  config: {
    defaultStyle: 'ordered',
    defaultColor: 'black',
    defaultSize: 'big',
    styles: ['unordered', 'ordered'],
    colors: ['green', 'black'],
    sizes: ['big', 'default'],
  },
},
```

### New lists and menu options

All `ListPluginConfig` fields are optional. The arrays also accept readonly tuples.

| New list | Menu array | Allowed values in built-in order | Default |
| --- | --- | --- | --- |
| `defaultStyle` | `styles` | `ordered`, `unordered` | `unordered` |
| `defaultColor` | `colors` | `black`, `orange`, `green` | `black` |
| `defaultSize` | `sizes` | `default`, `big` | `default` |

- Only empty block data (`{}`) uses new-list defaults. Supplying any field, even `items: []`, uses the saved values and the original defaults for missing fields.
- Each array sets the available choices and their order. Unknown values and duplicates are skipped, keeping the first occurrence. An omitted or non-array option, an empty array or one with no valid entries restores that group's built-in menu.
- An available configured default wins. Otherwise the first valid configured choice wins. With no valid array the original default applies. For example, `styles: ['ordered', 'unordered']` alone starts numbered lists, while omitting `styles` starts bulleted lists.
- A saved orange list stays orange if the menu only allows black. The single Black option stays visible until selected, then the group disappears. Editing, previewing and reloading preserve values outside the menu.

### CSS variables

Set these properties on the editor container. The colors below are listed in light / dark order. A single override works in both themes. Use `light-dark()` for different values. Overrides affect existing lists, markers and menu swatches in this editor and leave the stored codes unchanged.

```css
#editorjs {
  --styled-list-color-green: light-dark(#6d28d9, #c4b5fd);
  --styled-list-font-size-big: 24px;
  --styled-list-line-height: 1.8;
  --styled-list-indent: 2em;
  --styled-list-item-gap: 8px;
}
```

| Property | Default |
| --- | --- |
| `--styled-list-color-black` | `#191919` / `#f1f3f5` |
| `--styled-list-color-orange` | `#bf5000` / `#ffae67` |
| `--styled-list-color-green` | `#087c54` / `#63dca7` |
| `--styled-list-font-size-default` | `1rem` |
| `--styled-list-font-size-big` | `1.25rem` |
| `--styled-list-line-height` | `1.6` |
| `--styled-list-indent` | `1.65em` |
| `--styled-list-item-gap` | `0` |

### Try the settings locally

Open the [local demo](http://127.0.0.1:5174/?lang=en) after running `npm ci` and `npm run dev`. In **Settings**, choose defaults, use the checkboxes and arrows to change the block menu, then click **Add list**. Each group keeps at least one choice. Removing the selected default selects the first remaining option.

**Copy code** copies the `list` entry for `tools`, omitting options already implied by the defaults or menu. Turn on **Custom styles** to copy CSS separately and adapt `#editor` to your holder. The demo starts with a 3px item gap. The **JSON** tab shows the live block or document data.

**Reset settings** keeps your document. **Reset** in the header restores the sample after confirmation and keeps your settings. Switching languages keeps edits. Changing the tool configuration or language recreates the editor and clears local undo history. Reloading the page resets the demo.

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

## Releasing a stable version

1. Prepare the version, lockfile, both READMEs and changelog through a pull request to `dev`. Merge the release PR into `main` and wait for **Tests** to pass on that exact commit.
2. Before the first automated release, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for GitHub Actions, owner `webdevmurad`, repository `editorjs-styled-list`, workflow `release.yml`, environment `npm`. Allow direct `npm publish`. Create this connection within two days of the first publication. The GitHub environment accepts only tags matching `v*`. Use a GitHub-hosted runner with Node.js 24 and npm 11.5.1 or later. No npm token is needed.
3. After the maintainer approves the release, tag the current **main** commit as `vX.Y.Z` and publish a stable GitHub Release for that tag using the matching changelog entry. The default branch is `dev`, so verify the target commit. A tag push alone does not publish.
4. Follow **Release package** in Actions. It checks the tag, main CI and package metadata, attaches the tested archive and compares its SHA-512 digest after downloading it. Only the publish job requests an OIDC token. Retry a failed release run only after checking the cause. An identical version on npm is skipped. A different archive for the same version stops the job.
5. After publication or a retry with an identical archive, **verify-npm** waits up to five minutes for the exact version, including request time. It retries temporary failures after five seconds and limits each request to 15 seconds. A SHA-512 mismatch stops the job immediately. Once the registry matches the GitHub asset, `npm run verify:npm` installs the package in a clean project and checks the installed integrity, version, JavaScript, CSS and TypeScript declarations.
6. If verification times out, rerun only the failed **verify-npm** job once the version is available. After a successful release, check provenance on npm and sync `main` back into `dev` through a PR.

### Verify an existing release

In **Actions → Release package → Run workflow**, select `dev`, enter an existing tag such as `v1.0.1` and enable **Verify the published npm package instead of rebuilding the tag**. This mode downloads the original release archive and checks the matching npm version with read-only permissions. Leave the option unchecked to build and test the tag locally on the runner. Neither manual mode publishes or changes release assets.

Run `node --test tests/npm-release.test.mjs tests/wait-for-npm.test.mjs` to simulate registry delays, failures and mismatched archives offline.

[MIT](LICENSE) © webdevmurad
