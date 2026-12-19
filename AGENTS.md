# Site workflow

- Edit the source files in this project directly. The About page and portrait live in `content/about.html` and `content/micah-prof.jpg`.
- After changes, run `node build.mjs` from this directory and check the result with `node test.mjs`. The build regenerates the root HTML and replaces `dist/`, so keep edits in the source files.
- After each website update, summarize the changes and ask Micah whether to push them to GitHub. Wait for explicit approval for that update. Once approved, commit the relevant source files and regenerated pages, push to `main`, and verify the update on https://micah-li.github.io/.
