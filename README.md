# Somdeep's Portfolio
This is the repository for my portfolio website. The portfolio is hosted at https://somdeepkundu.github.io/

<!---![Portfolio Preview](https://raw.githubusercontent.com/somdeepkundu/somdeepkundu.github.io/main/docs/assets/gifs/portfolio_17.gif)--->
![Portfolio Preview](docs/assets/gifs/portfolio_17.gif)

This website is built with

* [Astro](https://astro.build) + [React](https://react.dev) (the site, in `web/`)
* GitHub Pages + GitHub Actions (deploys on every push to `main`)

## How it is organised

| Where | What |
|---|---|
| `docs/` | All content, same as before: Markdown pages, images, PDFs, and the web apps (`pujo-map/`, `epidemic-sim/`, `litfest/`, `moodi/`, `gram-suvidha-map/`). Every URL stays the same. |
| `web/src/data/projects.js` | The project cards on the home page and /projects/. Add a new project here. |
| `web/src/data/site.js` | Name, nav, social links, skills. |
| `web/src/components/react/` | The React parts: home page, the live "layers" hero, project grid. |
| `web/src/styles/` | Colours, fonts and layout. |

### Add a new project
1. Add a card to `web/src/data/projects.js` (newest first).
2. If it has its own page, add `docs/projects/your-project.md`. It appears at `/projects/your-project/`.

### Run it on your computer
```bash
cd web
npm install
npm run dev      # http://localhost:4321
```

## Versions
* `mkdocs-v1` (branch): the last MkDocs version of the site, kept frozen. To look at it: `git checkout mkdocs-v1`. Tip: on GitHub you can also make a tag or Release from it.
  To go back to it for good, restore `mkdocs.yml`, `requirements.txt`, `overrides/` and the old
  `.github/workflows/deploy.yml` from that tag.
<!---
```python
hello("world")
```
* 
> [!TIP]
> You can get the portfolio template from [Spatial Thoughts](https://github.com/spatialthoughts/portfolio-website-template)
--->
