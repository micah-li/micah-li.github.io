# Micah’s Homepage

A static site inside a working Windows-style Paint window. Unzip the project first. Open **dist/index.html** to view the included build, or use the steps below to rebuild it after editing. The site uses relative links and includes its images, icons and scripts.

## Edit the site

Edit the About page in `content/about.html`. Run `node build.mjs` from the project folder to update `dist/index.html`. Each build replaces everything inside `dist/`.

| What you want to change | Where to edit |
| --- | --- |
| Shared header | Edit the Paint title bar and Edit menu in `header.html`. The build inserts it at `{{header}}` in `layout.html` on every page. |
| Navigation links and browser tab title | Edit `pages` and `site` in `build.mjs`. The build fills in `{{nav}}` and marks the current page. |
| CV | Replace `content/cv.pdf`. The CV link in `header.html` opens it in a new tab. |
| Taskbar text | `layout.html` |
| Introduction, links and image description | `content/about.html` |
| Rotating Möbius strip | `assets/mobius.js` sets the geometry, pixel-art crab, colors and lap time. Click the strip to pause or resume. It starts paused when reduced motion is enabled. |
| Profile picture | The drawing in `content/micah-prof.jpg` appears first. Click or tap it to flip to `content/micah-photo.jpg`, then click again to flip back. Both images use the same square frame. Adjust the photo's `object-position` in `assets/styles.css` to change the crop. |
| Publications | Edit `content/research.html`. Duplicate the `<li>` for each new publication and update the title, summary, collaborators and links. |
| Math posts | Add a Markdown file to `content/posts/math/`. Set `section` to `Algebra`, `Analysis`, `Geometry`, `Topology`, or `Daily Diary`. Posts without a section go in Daily Diary. |
| Other posts | Add a Markdown file to `content/posts/other/`. |
| Mathematics PDFs | Add files to `content/pdfs/`. Set `title` and `section` in `content/pdfs/titles.json` using the exact filename as the key. PDFs without metadata appear in Geometry. Set `"blog": false` to keep a PDF available at its URL while omitting it from the blog. |
| Gallery | Add or remove files in `content/gallery/`. The build reads JPG, PNG, WebP, AVIF, GIF and SVG images in filename order, nine per page. |
| Drawing tools, window and styling | `assets/paint.js`, `assets/interface.js`, `layout.html` and `assets/styles.css` |

The gallery contains example images. Replace them before making the site public.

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

The optional `content/gallery/captions.json` maps exact filenames to captions. Omit an entry for a picture with no visible caption, or supply just an alt description. For example,

```json
{
  "01-surface.png": "A drawing of a surface",
  "02-walk.jpg": { "alt": "A trail under the trees" },
  "03-model.jpg": { "caption": "The finished model", "alt": "A paper torus on a desk" }
}
```

## Build and publish

1. Run `node build.mjs` in this folder with Node.js 22 or newer. There is no install step. The command regenerates `dist/`, so make edits in the source folders.
2. To preview locally, open `dist/index.html`. For a web server, run `python3 -m http.server 8000 --directory dist` and visit [localhost](http://localhost:8000/).
3. Put the contents of this folder at the root of a GitHub repository on the `main` branch. Include the hidden `.github/workflows/pages.yml` file. The generated `dist/` directory is ignored by Git.
4. In **Settings → Pages**, choose **GitHub Actions** as the source. Push to `main` or run **Publish to GitHub Pages** in the Actions tab. Each subsequent push rebuilds the site.

Alternatively, upload just the files **inside** `dist/` to a branch configured for static Pages hosting. Rebuild before each upload if you choose this method.

To check a change, run `node test.mjs`. It tests the shared header, local links, Markdown conversion, pagination, and galleries with and without captions in a temporary folder.

## Draw

Open **Edit** for Undo, Redo, Clear drawing and Save drawing. Choose **Edit → Blank canvas** to open an empty, scrollable sheet like classic Paint. You can also open `dist/paint.html` directly. Click **About** to return to the home page. Drawings are separate on each page.

Select a tool on the left, choose a color below and drag on the page. Click the pencil again to reveal its width settings. Right-click a color to set the secondary color, then right-drag to use it. Click the overlapping swatches to swap colors. On touchscreens, swipe to scroll by default. Tap a tool to activate drawing, then tap it again to resume scrolling.

- Hold Shift for a square, circle or snapped line. For a curve, drag a straight line, then drag a second time to bend it. Double-click or press Enter to close a polygon.
- Click with the text tool to type. Press Enter to place text, Shift+Enter for a line break or Escape to cancel.
- Select drawn marks and drag to move them. Delete removes the selection. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z redoes.
- Drag the eraser over the text, pictures or even the Paint window. Click `[restore me!!]` in the lower-right corner to bring the site back and keep any remaining drawing marks. Leaving or reloading the page also restores the site. On the blank canvas the eraser only removes drawing marks.
- Undo and Redo work on individual eraser strokes. **Clear drawing** clears both the drawing and the site erasures. **Save drawing** downloads the drawing alone on a white background.
- Drawings stay in the current tab while navigating when session storage is available. They are local to the visitor. Save important sketches before resizing, leaving or closing the tab.
