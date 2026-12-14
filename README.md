# OpenOOH docs site

The site at [openooh.media](https://openooh.media). A [Docsify](https://docsify.js.org) site that renders Markdown from the
`.github`, `signage-properties` and `venue-taxonomy` repos with a sidebar.
It has no build step.

## Run locally

```sh
python3 serve.py
```

Then open http://localhost:8000 (or pass a port: `python3 serve.py 8080`).

On `localhost`, the site reads the local repo checkouts beside this folder.
Anywhere else it reads `raw.githubusercontent.com/openooh/<repo>/main/...`.

Images: Obsidian `![[embeds]]` are looked up in each repo's media folder
(`MEDIA` in `openooh.js`), and any image that fails at its written path is
retried there by filename.

## Files

| File          | What it does                                                              |
| ------------- | ------------------------------------------------------------------------- |
| `_sidebar.md` | The sidebar: groups, labels, icons ([Tabler](https://tabler.io/icons)), order |
| `openooh.js`  | `ROUTES`: each sidebar route → source repo + file (+ optional `from`/`to` heading to show part of a file) |
| `openooh.css` | Styling                                                                   |
| `index.html`  | Loads Docsify                                                             |
| `serve.py`    | Local preview server only (not deployed)                                  |

To add a page, add a line to `_sidebar.md` and a matching entry in `ROUTES`.

## Publishing

GitHub Pages serves this repo from the `master` branch. Changes to the site
itself go live when they are pushed here. Changes to the specifications go live
when they are pushed to `main` in their own repo, with no change needed here.

`CNAME` sets the domain, and `.nojekyll` stops GitHub Pages hiding the
`_sidebar.md` file.
