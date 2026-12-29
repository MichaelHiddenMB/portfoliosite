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
| `js/desk.js` | What each object on the desk does |
| `js/binder.js` | The binder: its cover and draggable pages |
| `js/sound.js` | Click sounds and headphone music; `SONG` at the top picks the file |
| `css/desk.css` | Page around the 3D desk |
| `home.html` | The whole site on one page: Home, About, Projects, Fun, plus the links hotbar (shown on the desk monitor) |
| `about.html`, `projects.html`, `fun.html` | Only send old links to the right section of `home.html` |
| `css/style.css` | The scrapbook look; colors and fonts are at the top |
| `css/monitor.css` | Windows 95 pointers for the site when it shows on the desk monitor |
| `js/main.js` | Top bar scrolling, projects and links, and the fun facts list |
| `data/links.js` | Your links, shown in the Minecraft hotbar |
| `data/projects.js` | Your projects |
| `data/cards.js` | Cards in the binder, in page order (images in `assets/cards/`) |
| `tools/cursors.py` | Draws the Windows 95 pointers in `assets/cursors/`, used on the desk computer |
| `tools/doodles.py` | Draws the pen doodles on Home into `assets/images/home/doodles/` and on About into `assets/images/about/` |
| `tools/card_previews.py` | Rebuilds `assets/card-previews.webp`, the small cards shown while the sharp ones load. Run it after adding or changing card images |
| `assets/` | 3D model, favicon, images, and `resume.pdf` |
| `vendor/` | three.js 0.188 and its Draco decoder, kept locally |

## Rebuilding the desk model

```sh
blender -b -P blender/build_desk.py
```

This regenerates `blender/desk.blend` and `assets/models/desk.glb`. It overwrites hand edits to `desk.blend`, so save those under another name.

## Credits

Keyboard sounds in `assets/audio/keyboard.wav` are cut from [Wallhack K-001](https://mechvibes.com/sound-packs/wallhack-k-001) by enxircy, recorded by Euphrao's stuff, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Twelve keys were trimmed, mixed to mono, and leveled. Keep this credit (also at the bottom of `home.html`) while the sounds are in use.

The handwriting on the top bar and "Important Links" is Art Class (from ffonts.net, "Copyright belongs to the Creator", made with MyScriptFont). The tagline is [Atkinson Hyperlegible Next](https://fonts.google.com/specimen/Atkinson+Hyperlegible+Next). It and the other fonts are under the SIL Open Font License: [Bowlby One](https://fonts.google.com/specimen/Bowlby+One) and [Shantell Sans](https://fonts.google.com/specimen/Shantell+Sans). The hotbar uses [Minecraftia](https://www.dafont.com/minecraftia.font) by Andrew Tyler, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) (keep the credit at the bottom of `home.html`), and Minecraft's hotbar texture, © Mojang.

Card images come from [TCGdex](https://tcgdex.dev), the [Pokémon TCG API](https://pokemontcg.io), and TCGplayer via [TCGCSV](https://tcgcsv.com); the Chinese cards are cropped from collection screenshots. Card art is © Pokémon/Nintendo/Creatures/GAME FREAK.
