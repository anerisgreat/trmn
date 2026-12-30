# Season 2: the depth plan

Goal: two lives should differ in *what they are about*, not only in colours. And because one life-day takes a real day,
one single day has to be worth watching: real meals, weather that turns, a known café, a car with a history, a hobby that improves.

## 1. What is thin today
| Thin | Now | Target |
|---|---|---|
| Hobbies | 12, no skill, one at a time | 36 in 6 families, skill 0-100, a second hobby, gear that shows up at home |
| Events | 110 | ~195 |
| Personality | 5 traits | + big five, 1-4 life goals that are reached or given up, quirks |
| Weather | one kind per day, same climate for all | 7 climates, hour by hour: showers, storms, wind, heat, snow that stays, rainbow, real sunrise times |
| Seasons | 4 switches | gradual: blossom, high summer, falling leaves, bare, snow depth |
| Food | "Dinner" | 200+ named dishes by cuisine, season, budget and cooking skill; a favourite; visible on the plate |
| Cars | one prop | 16 vehicle types, owned through life, with colour, age and name |
| Homes | one plan per room | architecture styles, several floor plans, keepsakes from this very life |
| Places | anonymous | named venues in each town: a regular café, a rival one |
| Sets | 87 with colour variants | ~130, and at least 3 real layouts for each everyday one |
| Characters | 58 archetypes, 32 poses | weather clothing, more builds and gear, ~20 new poses with things in hand |
| Jobs | few titles per category | 4x titles with matching workplaces and scenes |
| Sound | 4-bar loop | songs with sections, weather sounds |

## 2. Better simulation
- Weather and season push mood, health and plans (cabin fever, heat, colds in winter, storms that cancel things).
- Personality steers hazards: open people travel and change hobby, conscientious ones save and stay, neurotic ones worry.
- Skills grow with use and fade without it; high skill opens events (exhibition, contest, record).
- Goals give a life a plot. Children, parents and friends have lives that reach back into this one.
- Cooking, fitness, money and company decide what is eaten; that feeds back a little into health.
- Everything stays deterministic, and every number is held by a check over 1000 lives.

## 3. Who builds what (one owner per file)
sim · world · schedule · sets-home · sets-out · sets-town · characters · lead (director, sky, UI, sound, docs, integration)

## 4. Order
1. Contract and stubs (lead) → 2. all workers in parallel → 3. integration, population checks, contact sheets → 4. fixes, docs, build.

## 5. Size
Total guard 50 MB; the hard host limit is 25 MiB for each single file. Code only: expected growth < 1 MB.
