# AutoManga for Manhuagui

A Chrome extension that shows every page of a manhuagui.com chapter in one continuous scroll, instead of one page at a time.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder.
3. Open any chapter, e.g. https://www.manhuagui.com/comic/28004/369532.html

## What it does

- Replaces the site's single-page viewer with all pages of the chapter, each labelled `n / total`.
- Loads the first 3 pages right away and the rest as you scroll.
- Uses the image server the site picked (your 线路 choice). If an image fails, it tries other servers, then shows a Retry button.
- Adds Previous/Next chapter buttons at the bottom. Opening another chapter repeats all of this.
- A link ending in `#p=N` scrolls straight to page N.

## Files

- `manifest.json`: extension manifest (Manifest V3).
- `decoder.js`: decodes the page list that the site hides in a packed, compressed script. It doesn't use `eval`.
- `content.js`: builds the page strip.
- `content.css`: hides the site's viewer and styles the strip.

## Limitations

- The site's ←/→ shortcuts still turn pages in the hidden viewer. Pressing → past the last page jumps to the next chapter.
- The mobile site (`m.manhuagui.com`) isn't supported.
