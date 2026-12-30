# Brief for every season 2 worker
Read first: `CLAUDE.md`, `docs/DEPTH.md`, `docs/CONTRACT.md` (whole), and `ASSETS.md` if you make geometry. Then read the files you own.
- You work in /home/aner/projects/apps/trmn together with seven others, at the same time, in the same working tree. Edit ONLY the files you own (Ownership table). Need something elsewhere? Say so in your final report; the lead integrates.
- Never commit, stash, checkout, reset, clean or restore anything in git: nothing is committed and the originals exist only here. For a new file: `git add -N <file>` only.
- Determinism: never Math.random() or Date.now(); makeRng(seed, offset) or ctx.rng.
- No network services, no new dependencies, no textures or model files. Compact readable code like the existing style, few comments.
- node: `/tmp/claude-1000/s/109596015754/scratchpad/node/bin/node`. Temporary files go in your own folder `/tmp/claude-1000/s/109596015754/scratchpad/<your-name>/`.
- The machine has 8 cores shared by eight: at most ONE chromium and TWO node workers at once each; every command under about 60 s, run checks completely, never loosen or shrink a check to make it pass. Stop only processes that you started.
- LOOK at your work: `scripts/shot.mjs` screenshots, contact sheets of several sets in one page (`/dev/preview.html?mod=...&ids=a,b&cols=2&w=640`), then Read the PNG and fix what looks wrong. Check day and night, and several seeds.
- Things that went wrong before: floating or sunken objects, people inside furniture, wheels off their axles, marks that face a wall, cameras behind walls, a mark whose person blocks the star, grass or roads clipping through floors, emoji that are missing in fonts.
- Aesthetic: lo-fi, warm, faceted low-poly, limited palette (`PAL`), chunky shapes, light carries the mood; quiet dry humour in all texts.
- Depth over polish of what exists: go wild inside your files, but finish: everything you add must be reachable and tested. When done, run your checks a last time.
- Final report, short: what you added (counts), check results as they really were, known flaws, requests for other files.
