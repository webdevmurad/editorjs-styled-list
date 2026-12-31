## 1.1.0

- Choose how new lists start with `defaultStyle`, `defaultColor` and `defaultSize`.
- Use `styles`, `colors` and `sizes` to choose which options appear in the block menu and in what order. Existing lists keep their saved values until you select a replacement.
- Customize colors, font sizes, line height, indentation and item spacing per editor with eight `--styled-list-*` CSS variables. Color overrides also apply to markers and menu swatches.
- Try the settings in the English or Russian demo and copy the tool configuration, CSS and saved JSON separately.

The six-field document format is unchanged. Omit the new options and CSS overrides to keep the 1.0.1 defaults.

## 1.0.1

- Undo and redo typing, splits, merges and multiline pastes within the active list.
- Keep Shift+Enter line breaks after saving, and continue bold text when splitting a formatted item.
- Paste lines and HTML lists as individual items while retaining surrounding text.
- Preserve relative links and use the editor's light or dark color scheme for text and markers.
- Check the 5 KiB gzip limit in CI and before building a release.

## 1.0.0

- Format all items and markers in an ordered or bulleted list with one of three colors and two sizes.
- Edit items with Enter, Backspace and Delete, and preview saved content in read-only mode.
- Load string items and flat Editor.js List 2.x entries. Save the original six-field format with string items.
- Use English or Russian labels and inspect live JSON in the demo.

Nested lists, checklists and custom numbering metadata are outside the 1.0 format.
