# Micah’s Homepage

A static site inside a working Windows-style Paint window. Run `node build.mjs`, then open **dist/index.html** to preview [micah-li.github.io](https://micah-li.github.io/).

## Edit the site

Edit the About page in `content/about.html`. Run `node build.mjs` from the project folder to rebuild `index.html`, the remaining pages in `pages/`, and the portable copy in `dist/`. The build overwrites these files.

| What you want to change | Where to edit |
| --- | --- |
| Shared header | Edit the Paint title bar and Edit menu in `templates/header.html`. The build inserts it at `{{header}}` in `templates/layout.html` on every page. |
| Navigation links and browser tab title | Edit `pages` and `site` in `build.mjs`. The build fills in `{{nav}}` and marks the current page. |
| CV | Replace `content/cv.pdf`. The CV link in `templates/header.html` opens it in the Paint PDF viewer when the site is served over HTTP or HTTPS. |
| Taskbar text | `templates/layout.html` |
| Introduction, links and image description | `content/about.html` |
| Rotating Möbius strip | `assets/mobius.js` sets the geometry, pixel-art crab, colors and lap time. Click the strip to pause or resume. It starts paused when reduced motion is enabled. |
| Profile picture | The drawing in `content/micah-prof.jpg` appears first. Click or tap it to flip to `content/micah-photo.jpg`, then click again to flip back. Both images use the same square frame. Adjust the photo's `object-position` in `assets/styles.css` to change the crop. |
| Publications | Edit `content/research.html`. Duplicate the `<li>` for each new publication and update the title, summary, collaborators and links. |
| Teaching | Edit `content/teaching.html` to update courses and grading history. |
| Organizing | Edit `content/organizing.html` to update organizing roles and activities. |
| Math posts | Add a Markdown file to `content/posts/math/`. Set `section` to `Algebra`, `Analysis`, `Geometry`, `Topology`, or `Daily Diary`. Posts without a section go in Daily Diary. |
| Other posts | Add a Markdown file to `content/posts/other/`. |
| Mathematics PDFs | Add files to `content/pdfs/`. Set `title` and `section` in `content/pdfs/titles.json` using the exact filename as the key. PDFs without metadata appear in Geometry. Set `"blog": false` to keep a PDF available at its URL while omitting it from the blog. |
| Gallery | Add personal photos to `content/gallery/Personal/` and math images to `content/gallery/Math Objects/`. The build reads JPG, PNG, WebP, AVIF, GIF and SVG images in filename order. |
| Drawing tools, window and styling | `assets/paint.js`, `assets/interface.js`, `templates/layout.html` and `assets/styles.css` |
| PDF viewer | `templates/pdf-toolbar.html`, `assets/pdf-viewer.js`, `assets/pdf-viewer.css` and the shared Paint tools in `assets/paint.js`. The build generates `pages/pdf.html`. |

### Add a post

Save a file such as `content/posts/math/a-question.md` with the following structure. The build uses the title on the blog and article pages and the excerpt in the page description. Dated posts appear newest first.

```md
---
title: "A question about surfaces"
date: 2026-12-18
section: Geometry
excerpt: "Gluing circles on a cylinder."
---

What happens when we **glue** the boundary circles together?

## First example

Start with a cylinder.
```

The metadata block is optional. Without one, use a top-level `#` heading for the title and an optional `YYYY-MM-DD-` filename prefix for the date. Markdown can include HTML. Use trusted source files.

Add `draft: true` between the `---` lines to keep a post out of the blog list and the generated site. Remove that line and rebuild when the post is ready. The Markdown file remains in the source folder.

Use `$x^2$` for inline math and `$$x^2$$` for displayed math. The diary’s `$\begin{align*} … \end{align*}$` equations also render as displays. [Marked](https://github.com/markedjs/marked) 17.0.5 and [KaTeX](https://github.com/KaTeX/KaTeX) 0.19.1 run during the build. The libraries are in `vendor/`. The KaTeX stylesheet, WOFF2 fonts and license are in `assets/katex/` so the posts work offline.

### Caption images

The optional `content/gallery/captions.json` maps paths relative to `content/gallery/` to captions. Supply just an alt description to describe a photo to screen reader users without showing a caption. For image credits, include `caption`, `author` and `source` and optionally a `license` with a `name` and `url`. See the Math Objects entries for examples.

The five older photo folders feed into one continuous Personal gallery. Keep their names and the order of `formerAlbums` in `build.mjs` intact so existing bookmarks still work. Math Objects starts at `misc-6.html`. Other folders become separate albums with nine images per page.

```json
{
  "01-surface.png": "A drawing of a surface",
  "Stanford/02-walk.jpg": { "alt": "A trail under the trees" },
  "03-model.jpg": { "caption": "The finished model", "alt": "A paper torus on a desk" }
}
```

## Build and publish

1. Run `node build.mjs` with Node.js 22 or newer. There is no install step. Run `node test.mjs` to check the site and links in both builds.
2. To preview the whole site, including the PDF viewer and short URLs, run `python3 preview.py` and visit [localhost](http://127.0.0.1:8128/). When opening HTML files directly from disk, PDF links use the browser’s regular PDF viewer.
3. In GitHub Desktop, commit the source changes and the regenerated pages together, then push to `main`. Keep unpublished drafts out of Git. Files committed to this public repository can be read even if the blog omits them.
4. GitHub Pages uses **Deploy from a branch → main → / (root)**. Keep `index.html` at the root. GitHub's built-in Jekyll build reads the [permalinks](https://jekyllrb.com/docs/permalinks/) in `pages/`. Keep the `.html` filenames so old bookmarks work. Link to pages without the extension or a trailing slash, as in [`/blog`](https://micah-li.github.io/blog). Use `./` for the homepage. The [branch build](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#static-site-generators) needs Jekyll enabled. Keep `.nojekyll` only in the local `dist/` copy. The Actions check verifies that committed pages match a fresh build.

## Read and mark up a PDF

Open the CV, a publication or a blog PDF. Scroll continuously, enter a page number, use Page Up and Page Down, or choose a zoom level. Click **Select text** to copy text. Choose a Paint tool to draw again. On touchscreens, tap a tool to start drawing and tap it again to scroll.

- The eraser removes ink and covers the document underneath in white. **[restore me!!]** reveals the original document while leaving the remaining ink in place. **Edit → Clear page** removes both ink and erasures from the current page. Undo and Redo follow your strokes across pages.
- **Edit → Save page as PNG** previews the current page with your marks. **Print** includes marks on all pages. Use **Download** or the filename in the title bar for the unchanged PDF.
- Marks are temporary and stay in the viewer. Save them before leaving or reloading. Close the viewer with the title bar’s X or Escape.

The viewer uses a local copy of [Mozilla PDF.js](https://mozilla.github.io/pdf.js/getting_started/) in `assets/pdfjs/`. Keep the library and worker versions together. The build lists the CV, publication and visible blog PDFs in `pdf.html`. The viewer accepts only filenames on that list.

## Draw

Open **Edit** for Undo, Redo, Clear drawing and Save drawing. Choose **Edit → Blank canvas** to open an empty, scrollable sheet like classic Paint. You can also open `dist/paint.html` directly. Click **About** to return to the home page. Drawings are separate on each page.

Select a tool on the left, choose a color below and drag on the page. Click the pencil again to reveal its width settings. Right-click a color to set the secondary color, then right-drag to use it. Click the overlapping swatches to swap colors. On touchscreens, swipe to scroll by default. Tap a tool to activate drawing, then tap it again to resume scrolling.

- Hold Shift for a square, circle or snapped line. For a curve, drag a straight line, then drag a second time to bend it. Double-click or press Enter to close a polygon.
- Click with the text tool to type. Press Enter to place text, Shift+Enter for a line break or Escape to cancel.
- Select drawn marks and drag to move them. Delete removes the selection. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes.
- Drag the eraser over the text, pictures or even the Paint window. Click `[restore me!!]` in the lower-right corner to bring the site back and keep any remaining drawing marks. Leaving or reloading the page also restores the site. On the blank canvas the eraser only removes drawing marks.
- Undo and Redo work on individual eraser strokes. **Clear drawing** clears both the drawing and the site erasures. **Save drawing** downloads the drawing alone on a white background.
- Drawings stay in the current tab while navigating when session storage is available. They are local to the visitor. Save important sketches before resizing, leaving or closing the tab.
