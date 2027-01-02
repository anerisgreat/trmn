# trmn

Static site: "The Truman Show" as a low-poly procedural life simulation. One person's whole life, broadcast by hidden cameras. No backend.

## Run / Build / Check

```sh
nix run            # serve on :8080 (Caddy)
nix build          # build to ./result/ (fails if the site exceeds 50 MB, or one file 25 MiB)
nix run .#phone    # the built site on a phone: temporary HTTPS address + QR code (-- . serves this folder as it is now)
nix run .#check    # every check below (-- town faces: only those); in the dev shell: node scripts/check.mjs
nix run .#stats    # aggregate stats across 1000 lives (-- --workers 4 --n 1000)
nix run .#schedule # daily schedule CLI (-- --help; --week prints seven days)

node scripts/check-life.mjs       # ~40 population targets, invariants, determinism (N=1000)
node scripts/check-schedule.mjs   # ~339k days: slots, vocabulary, coverage, casting
node scripts/season.mjs           # launched seasons must not have changed; --launch starts the last season of the list now (--next: a new one)
node scripts/check-episodes.mjs    # every event falls on a day that is broadcast; days after big events follow at once
node scripts/check-recap.mjs       # recaps: enough items, everybody's facts, whole sentences (--show SEED DAY prints them)
node scripts/check-specials.mjs   # holidays on the right dates, birthdays, adverts, awards (--show prints a ceremony)
node scripts/check-story.mjs      # what people say: on topic, no strangers, no repeats, and what happened to them shows (--show prints lines; needs the built model)
node scripts/check-music.mjs      # 920 songs: length, harmony, ranges, tuning, variety
node scripts/check-town.mjs       # extras: names, ages, the same barista and classmates, nobody twice (--show SEED)
node scripts/check-faces.mjs      # strangers differ, children look like both parents, faces keep their shape
node scripts/check-staging.mjs    # the star can be dressed for every scene; no duvet cuts through a bed
node scripts/check-stories.mjs     # memories, causes, grudges and heirlooms hold together (--show SEED prints a life's stories)
node scripts/check-world.mjs      # weather, food, belongings
node scripts/check-speed.mjs      # how long things take; the only check with a clock, so run it alone
node scripts/shot.mjs '/index.html?dev#seed=1&day=9000&slot=20&pause=1' out.png 1440 900   # headless screenshot
```

`node` is in the dev shell (`nix develop`). The checks take one to seven minutes each. Tune the model to meet a check; never loosen the check.
`TRMN_ROOT=$(readlink -f result) node scripts/shot.mjs …` screenshots the built artifact instead of the working tree.

**Nix gotcha**: the flake only sees git-tracked files. Run `git add -N <file>` for new files before `nix build`, or they are silently left out.
If a model hash is wrong, `nix build` prints the correct one; update `flake.nix` and re-run.

## Flow

`life.js` (whole life) → `schedule.js` (the day's scenes) → `render/director.js` (set, cast, light, cameras) → `ui/` (broadcast UI).
`chronicle.js` derives stats, chapters, awards and the epitaph from a life.

**`docs/CONTRACT.md` is the interface between these modules**: state keys, event ids, location ids, poses, cast tokens, archetypes, set shape. Read it before changing any of them, and add new vocabulary there first (`check-schedule.mjs` parses it).

## Channels and Seasons

Viewers type a name and see that name's life, live. Same name = same person for everybody. The full interface is behind `?dev`; the page must not mention seasons while there is only one. Details: `docs/CONTRACT.md`, "Channels and seasons".
After a season is launched its lives are fixed: changes to `life.js`, `world.js` or the name lists must not alter them. To set a name's sex, edit `friends.js`. Until the launch, changing the start date in `seasons.js` gives every name a new life.

## Key Files

| File | Purpose |
|---|---|
| `index.html`, `ui/` | Page shell; `main.js` wires all, `player.js` time, `timeline.js`, `panels.js`, `data.js`, `talk.js` (the talk box) |
| `ui/broadcast.js` | Television: the recap with its two hosts, the birthday, holiday and awards shows (`SHOWS`), the advert break, the "While you were away" card, the picture to send |
| `ui/news.js`, `ui/cast-list.js` | The lines of the news strip; who is who in the picture |
| `ui/moment.js` | What the story teller knows about somebody today: traits as they are now, marks, news. Runs in Node too |
| `ui/life-worker.js` | Simulates a life aside; `loadLife()` and `loadStar()` in `data.js` ask it. Class instances in a life need `revive()` in `life.js` |
| `ui/biography.js` | What a whole-life recap says about everybody (birth, family, work, marriages, children, now), the goodbye screens of the shorter ones, and which moments are picked: ranked, never random |
| `ui/quips.js` | Everything Dot and Gus say off the cuff, by mood and by topic; add lines there, one per row |
| `ui/occasions.js` | Real holidays (also Jewish, Muslim, Lunar) by the viewer's calendar, birthdays, and the lines for them; days of mourning are `solemn`: no jokes, no adverts |
| `ui/adverts.js` | The invented sponsors, one per row; their models are `PRODUCTS` in `render/sets/studio.js` (preview: `/dev/preview.html?page=/dev/adverts-preview.js`) |
| `ui/awards.js` | The weekly awards: `week()` judges one channel (in the guide worker), `ceremony()` compares them |
| `ui/captions.js` | Subtitles: what people say (spoken by the voices) and, in italics, what the star thinks when alone |
| `ui/story.js`, `ui/story-worker.js` | The language model (TinyStories-Instruct-8M, 10 MB) in our own engine: WASM kernel, KV cache, tokenizer. No library, no CDN |
| `ui/scenario.js` | The story around a scene that makes the model say something fitting; stand-in names; what a mark does to the talk (`STAYS`); what is thrown away. Read `docs/STORY.md` first |
| `ui/guide-worker.js` | What is on now on every channel in the viewer's list |
| `render/sets/studio.js` | `show/studio`, the hosts' desk, `show/portrait`, the family photograph, and `show/advert`; never used by a schedule |
| `ui/audio.js` | All sound, made in code: room sounds by location, voices, when which music plays and where it comes from (car radio, stage). Starts only on a click |
| `ui/score.js`, `ui/band.js` | The composer (23 styles, everybody's own theme, song and band names) and the players (69 instruments, all synthesised) |
| `ui/voice.js`, `ui/voice-worker.js` | The invented language: runs the tiny-trmn-tts model (`assets/voice/voice.bin`) in plain JS + WASM SIMD |
| `friends.js`, `names.js`, `names-data.js` | Name → seed, sex, how it is written; `friends.js` is edited by hand |
| `seasons.js` | The list of season starts; everybody's age at that moment. The start date is part of every seed |
| `world.js`, `food.js`, `belongings.js` | Climate and weather; dishes; cars, homes, keepsakes and place names. Run in Node too |
| `adventures.js` | 173 further experiences, one row each: age, rate, conditions, headline, scenes, effects. `after=` makes a story of several. Add experiences here |
| `stories.js` | What makes a life a story: moments that change people for good, the cause of an event, what people owe each other, heirlooms. One row each; `docs/CONTRACT.md`, "Stories" |
| `render/things.js` | What such an experience is about, as a thing (balloon, sandcastle, sheep); the director finds a free spot. Preview: `/dev/preview.html?page=/dev/things-preview.js` |
| `render/bedding.js` | The duvet laid over whoever is in a bed (`userData.bed` of the set) |
| `life.js` | Life simulation, PRNG, people, `EVENT_INFO`. Runs in Node too |
| `chronicle.js` | `buildChronicle(life)`, `statsUpTo(life, day)`. Runs in Node too |
| `schedule.js` | 96-slot day, scene catalog, `EVENT_STAGING`, weather, seasons. Runs in Node too |
| `locations.js` | Wall, floor and accent colours per location. Runs in Node too |
| `render/kit.js`, `render/props.js` | Low-poly primitives, palette, `bake()`; reusable furniture and scenery |
| `render/sets/*.js` | The 131 sets, one function per location id |
| `render/characters.js`, `render/faces.js` | Characters, archetypes, poses, pets; the drawn part of a face |
| `render/town.js` | Who the extras are: staff, colleagues, classmates, residents, strangers; each with a name, a face and an age. Runs in Node too |
| `render/looks.js` | The ~45 genes of a face, in groups inherited together (a child has one parent's nose, the other's eyes), and what they measure at every age. New features go here. Preview: `characters-preview.js&sheet=kids&face=1` (real families) |
| `render/director.js` | Stages one schedule entry: marks, casting (`REGULARS`, `STAFF`), cameras |
| `render/post.js`, `render/sky.js` | Colour grade and grain, a film stock for every age (`STOCK`), less colour after a death; sun, stars, rain and snow |
| `dev/` | Preview pages for sets and characters |
| `vendor/` | three.js r160 |
| `flake.nix` | Build, size guard, Caddy server, `storyModel` (the language model, packed by `scripts/pack-story.py`) |

See `ASSETS.md` for how to make sets, props and characters.

## Conventions

- **Determinism is sacred**: never `Math.random()`. Always `makeRng(masterSeed, offset)`.
- **Real time by default** (`ui/live.js`): the star's clock is the viewer's local clock, and at 06:00 the next episode begins. A year of the life has 36–37 episodes (`episodes()`): every event day is one of them, quiet weeks are skipped. The show has run since the birth, whenever the season began: `archive()` has all days, `episodes()` those since the start. 1×, 10× and Reel are for replays.
- `masterSeed` = the birth moment in unix seconds, so the real date decides the age. No seed in the address = the main channel: `starNow()` gives the same star to everybody, and the next one is born when it ends.
- A life that is over, or not yet born, runs as a repeat in Live.
- PRNG offsets: `0–36500` life, daily; `-1` traits; `-2` family layout; `-3` life plan; `-4` goals and quirks; `-5` age at the start of a season; `-6` family plans; `-7` heirlooms; `-10` to `-12` habits, chapters and epitaph (`chronicle.js`); `50000–199999` schedule (allocation at the top of `schedule.js`); `200000+` location appearance.
- Address parameters: `#name=Aner`; with `?dev` also `#at=2026-12-30T03:20 (pretend it is this moment) #seed= &day= &slot= &pause=1 &tab=numbers &low=1 &end=1 &loc= &hour= &weather=`.
- Console handles: `window.__life`, `window.__show` (`goto`, `setScene`, `pause`, `info`).
- No textures, model files or new dependencies: geometry is code.

## Critical Gotchas

- `buf` holds `DAYS * FIELDS` floats (`FIELDS` = 44). **Never spread it**; use `buf[d * FIELDS + F.X]`.
- `buf` has alive = 0 on `deathDay` itself. `numChildren` counts living children only.
- `eventLog` entries are objects (`{ id, personId?, attended?, … }`): use `e.id`.
- `mat()` returns shared, cached materials. Clone before changing one.
- Kit shapes are positioned by their **bottom**; `ball()` by its centre.
- Sitting characters have their origin at the chair, lying ones at the **middle of the body**.
- `MeshFlatMaterial` does not exist; use `MeshLambertMaterial { flatShading: true }` (`mat()` does).
- The model only knows the names in its vocabulary: `scenario.js` gives everybody a stand-in name and changes it back. A real name in a prompt makes it talk to strangers.
- "Unexpected end of input" on an import usually means a 404 (file not tracked or not rebuilt), not a syntax error.
- The speech model expects energy as RMS (0–0.15). Repack it with `scripts/pack-voice.py`; the WASM kernel's source is `scripts/voice-kernel.c`.
