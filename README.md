# portfoliosite

Personal website: links, projects, about me, and a fun about me. Plain HTML, CSS, and JavaScript with no build step.

## Run it

The 3D desk needs a local server (opening the file directly won't work):

```sh
python3 -m http.server 8000
```

Then go to http://localhost:8000. VS Code's Live Server works too.

## Where things are

| File | What it's for |
| --- | --- |
| `index.html` | The 3D desk (front page) |
| `js/desk.js` | What each object on the desk does; Smiski names and captions are at the top |
| `js/sound.js` | Click sounds and headphone music; set `SONG` to use your own file |
| `css/desk.css` | Buttons and captions over the desk |
| `home.html` | Home: intro, links, featured projects (shown on the desk monitor) |
| `about.html` | About me |
| `projects.html` | All projects, with tag filters |
| `fun.html` | Fun about me |
| `css/style.css` | Styling for those pages; colors and fonts are at the top |
| `js/main.js` | Menu, rendering, and the fun facts list |
| `data/links.js` | Your links |
| `data/projects.js` | Your projects |
| `assets/` | 3D model, favicon, images, and `resume.pdf` (add your own) |
| `vendor/` | three.js 0.188 and its Draco decoder, kept locally |

## Rebuilding the desk model

```sh
blender -b -P blender/build_desk.py
```

This regenerates `blender/desk.blend` and `assets/models/desk.glb`. It overwrites hand edits to `desk.blend`, so save those under another name.
