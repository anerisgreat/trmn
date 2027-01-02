# trmn module contract

Concept: a broadcast. Someone's whole life is a TV show filmed by hidden cameras in low-poly dioramas.
Tone: lo-fi, warm, faceted, quiet, a little wistful. Shapes chunky, palette limited (`PAL`), light carries the mood.

## Rules for everyone
- Determinism: never `Math.random()` or `Date.now()` in generated content. Use `makeRng(masterSeed, offset)` / `ctx.rng`.
- No new dependencies, textures or binary assets. Geometry is code. Whole site < 50 MB, no single file > 25 MiB.
- Plain ES modules; `three` via importmap (only from render/ and ui/). life.js, schedule.js, chronicle.js, locations.js must run in Node.
- Edit only the files you own. If you need a change elsewhere, say so in your final report.
- Prefer kit.js/props.js. y is the bottom of a shape. Never mutate a `mat()` result (shared cache); clone it.
- Checks: run independent slow things in parallel and keep each command under ~60 s, without shrinking the sample or skipping checks.
  At most one chromium and two node workers per agent at a time (8 cores are shared by six agents).
  Preview many sets in one page (contact sheet) rather than one page each.

## Ownership
| Files | Owner |
|---|---|
| life.js, chronicle.js, stats.mjs, scripts/check-life.mjs | sim |
| world.js, food.js, belongings.js, scripts/check-world.mjs, render/food.js, render/gear.js | world |
| schedule.js, schedule-debug.mjs, scripts/check-schedule.mjs | schedule |
| render/sets/home.js, render/sets/homeplus.js, locations.js | sets-home |
| render/sets/travel.js, render/sets/nature.js, render/sets/outdoors.js, render/vehicles.js | sets-out |
| render/sets/civic.js, render/sets/work.js, render/sets/leisure.js, render/sets/town.js | sets-town |
| render/characters.js, render/faces.js, dev/characters-preview.js | characters |
| index.html, ui/*, render/director.js, render/post.js, render/sky.js, render/kit.js, render/props.js, docs/, flake.nix, dev/preview.html, scripts/shot.mjs | lead |

## Life state: getDay(buf, day) keys (existing ones keep their names and meaning)
alive health sick disabled chronicDisease eduStage inCollege collegeDropout employed jobTier incomeLevel retired
inRelationship married everDivorced divorceCount widowed numChildren friendCount loneliness wealthLevel debtLevel
NEW: jobCategory (0 none, 1 service, 2 professional, 3 trade, 4 creative), happiness 0-100, stress 0-100, fitness 0-100,
fame 0-100, knowledge 0-100, creativity 0-100, karma 0-100, housing (0 parents, 1 dorm, 2 rental, 3 small house, 4 big house, 5 care home),
pet (0 none, 1 dog, 2 cat, 3 other), grandchildren, countriesVisited, addiction (bool), hobby (0 none, else index into HOBBIES).
eduStage: 0 none, 1 kindergarten, 2 primary, 3 secondary, 4 high-school graduate, 5 in college, 6 graduate.
`simulateLife(masterSeed)` → `{ traits, buf, eventLog, people, deathDay, causeOfDeath, name }` (name = {first,last}).
people entries: { id, role, seed, sex, birthDay, deathDay, hairType, hairColor, eyeColor, name, occupation? }; spouses are `spouse_0..n`
with marriedOnDay/leftOnDay; partners `partner_n`; pets `pet_n` with species; grandchildren `grandchild_n`; coworkers `coworker_n`; rival/mentor allowed.
NEW (season 2) state keys: hobbySkill 0-100 (skill in `hobby`), hobby2 (index or 0), cooking 0-100, familyBond 0-100, purpose 0-100. New fields go at the END of the buffer layout.
NEW `traits`: openness conscientiousness extraversion agreeableness neuroticism, each 0..1 (extraversion = 1 − introversion).
NEW on the life object: `goals`: [{ id, name, icon, setDay, doneDay|null, droppedDay|null }], `quirks`: [{ id, name }] (2-3 for life).
NEW `HOBBY_INFO`: [{ id, name, family: 'art'|'craft'|'sport'|'mind'|'nature'|'stage', icon }], same index as HOBBIES (0 = null).
Also: `jobs[].work` (location id of the job), `life.countries`, `life.collects`; season 2 events carry payload such as `vehicle`, `hobby`, `goal`, `dish`. `JOB_TITLES[category]` lists all titles.
`EVENT_INFO` export: { [eventId]: { name, category, icon (one emoji), tone: -2..2, headline: string with {name} {person} {age} } } for EVERY id that can appear in eventLog.
`HOBBIES` export: ['', 'painting','guitar','gardening','running','reading','chess','fishing','photography','cooking','woodwork','gaming','dancing',
  (new, 13..36, in this order) 'cycling','swimming','climbing','skiing','yoga','football','tennis','surfing','hiking','birdwatching','astronomy','beekeeping',
  'pottery','knitting','sewing','model_trains','baking','piano','singing','theatre','writing','collecting','magic','motorbikes'].

## Event ids that have scenes (sim emits; schedule stages; UI narrates)
Existing 31 stay. New: first_word first_steps first_day_school lost_tooth learn_bike imaginary_friend bully_encounter school_play science_fair
sports_win first_crush first_kiss first_heartbreak prom drivers_license exam_failure scholarship graduation_party gap_year study_abroad
first_apartment buy_home buy_car sell_home adopt_pet pet_death engagement wedding_anniversary affair reconciliation pregnancy_loss
grandchild_born child_graduates child_leaves_home family_reunion burnout sabbatical award big_project workplace_romance start_business business_failure
fired_scandal union_strike volunteer_work vacation_beach vacation_mountains vacation_abroad concert festival museum_visit sports_match marathon learn_instrument
publish_book art_exhibit viral_moment lottery_win inheritance stock_crash scam_victim tax_audit burglary lawsuit jury_duty arrested car_crash natural_disaster
power_outage addiction_onset addiction_recovery depression_episode therapy surgery cancer_diagnosis cancer_remission heart_attack stroke dementia_onset
new_hobby midlife_crisis spiritual_awakening school_reunion rekindled_friendship lifelong_dream volunteer_award retirement_party move_care_home last_goodbye
studio_light_falls deja_vu_day radio_glitch (three very rare "the show leaks through" events)

Season 2, new event ids:
first_haircut learn_swim treehouse lemonade_stand sleepover chickenpox broken_bone summer_camp school_trip spelling_bee first_phone got_glasses braces detention
learn_to_cook car_breakdown roommate_trouble all_nighter student_protest internship blind_date move_in_together surprise_party wedding_guest road_trip camping_disaster
cruise ski_trip food_poisoning heatwave big_storm snowed_in first_snow home_renovation housewarming new_neighbour neighbour_feud garden_prize cooking_contest
chess_tournament hobby_milestone collection_complete record_release big_catch summit_reached tattoo bad_haircut lost_wallet found_money night_class language_learned
job_interview remote_work pay_cut coworker_farewell patent keynote mentor_someone blood_donation rescue lost_pet pet_found child_first_day_school child_sick
child_wedding child_in_trouble parent_moves_in kidney_stone hearing_aid hip_replacement first_grey_hair reading_glasses grandchild_visit memoir time_capsule
old_letter_found eclipse northern_lights meteor_shower goal_reached goal_dropped favourite_cafe_closes ran_into_ex
Season 3, families and years:
funeral child_death remembrance parents_divorce parent_new_partner parent_job_loss home_alone paper_round favourite_teacher school_dance best_friend sibling_wedding niece_nephew_born sibling_fallout sibling_peace parent_care child_first_steps child_learns_bike great_grandchild_born friend_quarrel street_party honeymoon silver_wedding golden_wedding proposal_rejected coming_out big_birthday bad_boss business_trip reply_all first_day_retired first_vote stops_driving wisdom_teeth locked_out stuck_in_lift
seen_that_extra rain_only_here sky_tear (three more very rare "the show leaks through" events)

## Schedule: SCENES[sceneId] = { label, location, defaultDuration, minDuration, maxDuration, pose, cast, weatherSafe? }
generateDaySchedule(...) → [{ slot, duration, sceneId, location, label, pose, cast, as? }].
`as`: the scene whose place, pose and marks are borrowed: `first_day_at_work` happens at the star's own workplace.
pose ∈ POSES. cast = array of tokens, resolved by the director to living people:
spouse partner child children parent parents mother father sibling friend friends grandparent grandchild great_grandchild coworker pet, or `extra:<archetype>`.

## POSES (characters implement; everyone else refers to)
idle walk run sit sit_work sit_eat sit_read sit_drive lie sleep talk wave cheer dance hug cry cook clean carry hammer paint guitar phone
push_swing crawl sick think bow exercise hold_baby sit_hold_baby sit_guitar
drink write knit garden pottery fish swim cycle ski skate climb yoga piano sing juggle photograph telescope bowl sweep umbrella
sit_drink sit_play sit_write

## Archetypes (`extra:*`, characters implement)
baby toddler child teen adult elder doctor nurse teacher student chef waiter barista office_worker executive builder mechanic farmer shopkeeper police
firefighter judge priest musician dj artist athlete coach lifeguard scientist librarian pilot flight_attendant driver mourner bride groom clown
tourist hiker camper punk hippie goth gamer jogger beachgoer security camera_operator director_man
baker barber vet dentist postman fisherman sailor skier swimmer cyclist climber dancer singer beekeeper potter knitter cleaner delivery_rider paramedic soldier monk
influencer birdwatcher astronomer market_seller street_performer cowboy surfer

## characters.js
makeCharacter(spec) → { group, height, setPose(name), update(t, dt), setExpression(name), say(on:boolean), dispose() }. Origin at the feet, facing +z.
In sit poses the group origin is the CHAIR's origin (seat height 0.46). In lie/sleep the origin is the body's CENTRE (mid-length, on its back): the body lies along z with the head at -z, resting on y = 0. A lie mark is the mattress centre, with mark.y = mattress top.
specForProtagonist({ masterSeed, traits, day, state, scene }) / specForPerson(person, day, { scene, masterSeed }) / specForExtra(archetype, rng) → spec.
makePet(species, rng) → same interface. Expressions: neutral happy sad angry surprised sleepy sick love.

## Sets: `export const SETS = { [locationId]: (ctx) => ({ group, indoor, marks, lights, camera?, cameras?, animate? }) }`
ctx = { id, seed, rng, hour, night, dusk, skyColor, season 0 winter..3 autumn, weather clear|cloudy|rain|snow|fog, wall, floor, state }
marks = { main: {x,y?,z,ry?,pose?}, others: [at least 3, more for crowds; keep clear of furniture] }; mark.pose 'sit'|'lie'|'stand' describes the furniture.
others[0] should be the natural conversation partner of main.
lights = [{x,y,z,color,intensity,distance,always?}], at most 3. Sun, hemisphere, sky and precipitation come from the director.
camera = { pos, look, fov } optional default framing (FOV 26, 2.39:1, wide!). cameras = extra hidden-camera angles, each { name:'LAMP CAM', pos, look, fov }: give 1-3.
animate(t, dt) for small life: steam, water, flicker. Wrap moving things in live(). Outdoor sets extend the ground to at least 40x25 and include a backdrop.
See render/sets/_example.js. Rooms: 9-11 wide, 5-6.5 deep. Budget per set: < 12k tris, < 60 draw calls after bake.
Preview: node scripts/shot.mjs '/dev/preview.html?mod=/render/sets/home.js&ids=a,b&hour=21&cols=2&w=640' out.png 1280 804

## Location ids
sets-home: home home/bedroom home/bathroom home/kitchen home/yard home/living_room home/children_room home/nursery home/desk home/dining_room home/garage home/attic
  friend_home dorm/room | travel: car transit street neighborhood airport airplane train_station gas_station hotel abroad/city abroad/temple
sets-civic: school/classroom school/nap_room school/cafeteria school/playground school/stage school/gym university/hall university/library university/lab
  university/cafeteria university/graduation hospital hospital/room hospital/delivery doctor_office therapy_office courthouse police_station bank care_home cemetery chapel
  | work: office office/conference cafeteria job_site store studio workshop restaurant_kitchen farm factory salon newsroom
sets-leisure: venue bar cafe restaurant cinema gym museum concert casino arcade supermarket bookshop swimming_pool stadium amusement_park rooftop community_hall
  | town: bakery barber laundromat market library post_office vet dentist daycare bowling ice_rink karaoke dance_studio pottery_studio climbing_gym theatre
  music_room nightclub city_square fire_station warehouse call_center mechanic aquarium observatory polling_station
  ambulance lift
  | nature: park beach forest campsite mountain lake festival zoo garden_center show/control_room show/edge
sets-out: pier harbour ski_slope desert hot_spring river allotment boat train bike_path lighthouse countryside
sets-homeplus: home/balcony home/basement home/hobby_room home/laundry home/treehouse home/hallway
`show/studio` (hosts' desk, extras `host1` and `host2`) and `show/portrait` (the family photograph, cast by person: `id:mother`, `id:sibling_0`, …) are shown only by `ui/broadcast.js`; a schedule never uses them. show/control_room is the TV studio behind the moon (monitors, crew). show/edge is the painted sky wall with a stair and an exit door, used for the final day.

# Season 2 modules
All of world.js, food.js, belongings.js are pure: they run in Node, import at most `makeRng`/`getDay`/`F` from life.js, use only the given seed, and cost < 0.1 ms per call.
PRNG offsets: world 1900000-2099999, food 2100000-2299999, belongings 2300000-2499999. Sets, props and gear use ctx.rng.
Working stubs with these signatures exist from day one; owners replace the insides and keep the shapes.

## world.js
birthDoy(seed) · doyOf(seed, day) · seasonOf(seed, day)
climateOf(seed) → { id, name, region } — id: temperate maritime mediterranean continental nordic desert tropical; region: coast city plains hills mountains.
dayWeather(seed, day) → { kind, lo, hi, wind, storm, snowDepth, headline } — kind is the dominant one of clear cloudy rain snow fog (the five every set knows).
weatherAt(seed, day, hour) → { kind, temp °C, wind 0-1, precip 0-1, cloud 0-1, storm, rainbow, snowDepth cm, wet 0-1 }. It changes during a day.
sunTimes(seed, day) → { rise, set } local hours. solarHour(seed, day, hour) → the same light on a standard day (rise 6.5, set 19), for sky and lamps.
phaseOf(seed, day) → { blossom, leaves, autumn, bare, heat } each 0-1, gradual through the year.
schedule.js re-exports seasonOf and `weatherFor` (= dayWeather().kind).

## food.js and render/food.js
tasteOf(seed) → { cuisine, favourite: dishId, hates: ingredient, drink }.
mealFor(life, day, slot, entry) → { id, name, icon, cuisine, meal: breakfast|lunch|dinner|snack|drink|cake, look, drink|null, quality 0-1 } or null when the scene has no food.
Budget, season, age (babies drink milk), cooking skill, place, holidays and birthdays decide.
look = { vessel: plate|bowl|box|mug|board|pan|cone|cake|glass|basket, shape: mound|flat|stack|slices|soup|whole|skewer|noodles|pieces, colors: [hex, …1-4], steam }.
render/food.js: makeDish(meal) → Group, base at y=0, about 0.3 m wide; makeDrink(meal) → Group. Sets put it in front of main when `ctx.meal` exists.

## belongings.js and render/gear.js
vehiclesOn(life, day) → [{ id, type, color, name, sinceDay, wear 0-1 }], first = the one in use; [] = none.
VEHICLE_TYPES: hatchback sedan wagon suv pickup van sports convertible beetle kei classic electric camper motorbike scooter bicycle.
homeOn(life, day) → { key, kind, style, plan 0-1, sinceDay, town } — style: cottage modern industrial farmhouse townhouse bungalow brick_block loft cabin.
placeFor(life, day, location) → { key, name, style 0-1, regular } or null: named venues of the current town; people mostly go to their regular one.
keepsakesOn(life, day) → [{ id, day, eventId, label }], newest first: trophy photo souvenir_snow shell postcard medal ticket diploma ring_box baby_shoes guitar painting plant pet_bowl record book vase letter globe jersey ship_bottle.
render/gear.js: hobbyGear(hobbyId, { skill, rng }) → Group on the floor, footprint ≤ 1 x 0.6 m, back against -z; keepsake(k, rng) → Group ≤ 0.25 m for a shelf.

## render/vehicles.js
makeVehicle({ type, color, wear }, { night, ladder }) → Group; faces +x, wheels stand on y=0, centred. Used by street, yard, garage, gas_station, traffic. The `car` set is the cutaway of the type in ctx.vehicle.

## ctx, new keys (always present; null or {} when unknown). Sets must also work without them (preview page).
temp wind storm snowDepth wet phase climate meal vehicle vehicles homeInfo place keepsakes hobby {id, skill} | null, hobby2 | null.
ctx.rng is already seeded by the home's key or the venue's key: pick the layout variant FIRST from it, so a place keeps its layout.

## Sets that have the gear already
Some poses bring big gear along (bicycle, telescope, yoga mat, potter's wheel, bowling ball). A set whose furniture already contains it at the marks says so with `marks.has = ['yoga', 'telescope', …]` (pose names), and the character leaves its own at home.

## Characters, season 2
specFor*(…, wear) also reads temp wind precip snowDepth night hi hobby climate and had (event id → last day). makePet(species, rng, { age }). setPose(name, { gear: false }). c.cradle() → where a held baby lies, in the holder's space, valid after update().

## Walking worlds, camera lenses
ctx.walking = { speed, pose } when the scene is walked, run or cycled. A set that can, returns `walks: { dir }` beside marks and scrolls its world past the star.
Cameras may carry `lens`: peephole mirror binocular keyhole button cctv round dash wide. Without it the director guesses from the camera's name.

`STATIONS` in director.js books the staff of a place at fixed marks (location → index in `marks.others`), and visitors never get them. `STAFF` gives the star's own mark in `work_*` scenes. `marks.does` lists the poses that fit the work at the main mark.

## Who sits where in a car (every cutaway vehicle: car, camper)
marks.main = the driver; others[0] = front passenger; others[1], others[2] = back seat. The director swaps people: nobody under 17 drives, a grown-up does,
children sit in the back, and it adds the child seats itself (`childSeat` in props.js). Set `marks.driver = true` on such a set so that the director knows.
Vehicles that rock carry `userData.ride = true` on the rocking group (see `sway` in travel.js); the director moves everybody aboard with it.

## Channels and seasons
A viewer types a name; the name is the star. `names.js`: `readName(typed)` tidies it (`key`, in capitals, decides the person), `castName(typed, season)` → `{ seed, sex, first, last, known }`, which goes into `simulateLife(seed, who)`. Sex: `friends.js` (edited by hand), then `MORE`, then the big table (`names-data.js`, made by `scripts/pack-names.py`), else a coin toss by name.
`seasons.js`: `STARTS`, the list of season starts (a future date waits for its day). The start, in seconds, is hashed into the seed of every name, so another date is another cast.  `firstDay(life)` = the star's day of life on that day (PRNG offset −5; 10% are born within two weeks, the others are up to 60 years old, nobody within 300 days of death).
`ui/live.js`: `channelAt(life, ms)` → `{ state: 'unborn' | 'live' | 'over', day, n, days }` (`day`: day of the life, `n`: number of the episode, `days`: until the birth). `life.channel` marks a named life; it runs once, without repeats.

**Episodes.** One real day shows one day of the life, and a year of the life has only 36 or 37 of them. `episodes(life)` chooses which: every day with an event is on air, the days after a big event follow one another (illness, holiday, mourning, honeymoon), weekdays stay in order where they can, and quiet weeks are skipped. So long things (school, a career) go ten times faster and short things run at their own speed. The simulation itself keeps years of 365.25 days. `scripts/check-episodes.mjs` checks all of this. What must happen shortly after an event is an event too (`THEN` in `life.js`: funeral, honeymoon, first Monday of retirement).
Modes in `ui/main.js`: `gate`, `watch`, `retro` (finished lives only), `dev` (`?dev`). Addresses: `#name=Aner`, `&season=1`; in dev also `#seed= &day= &slot=`. `#at=` works in dev and on localhost.
`node scripts/season.mjs --launch` starts the last season of the list now and stores a fingerprint in `scripts/launched.json` (`--next` adds a season, `--again` starts the last one over); without arguments it checks that no launched season has changed. After a launch, `life.js`, `world.js` and the name lists must keep giving the same lives.

## Specials (ui/broadcast.js, never part of a life or a schedule)
`occasion(ms)` → `{ id, key, name, text, decor, lines }`, `{ solemn: true }` or null, by the viewer's own calendar. `solemn` or a heavy event (tone ≤ −2) in the last five days: no adverts, no birthday.
Before `director.show`, set `dressed.decor` (a key of `DECOR`) for `show/studio` and `onSale.ad` (a row of `ADS`) for `show/advert`; both live in `render/sets/studio.js`.
Awards: Friday to Sunday, the last seven days on air of up to 12 channels. The guide worker takes `{ awards: true, names, ms }` and answers `{ awards: [...] }`; a channel in mourning is left out.

## Adventures (adventures.js)
One row per experience; the columns are explained at the top of the file. A row becomes an event id (life.js), its scenes `<id>`, `<id>_then`, `<id>_last` (schedule.js) and a line in the chronicle. Weather conditions make the event wait up to 12 days for a fitting day.
`taste(seed, id)` is fixed for life: 55 % of all things never interest somebody, 12 % come back every chance there is. For 16 days after a heavy event nothing from this table happens. Cast tokens for children, grandchildren and pets are left out where there are none.
render/things.js: `THINGS[sceneId] = [where, rng => group]`, where = front | side | back | sky. Standing on y = 0, looking towards +z, no lights of its own.

## Stories: one thing leads to another (stories.js)
Data and pure helpers; `life.js` runs them, everything else only reads. Nothing may be hidden: whatever happens here is a scene, a line under the title, or something the hosts say.
- **Marks** (`MARKS`, `GRIEF`): 5–10 moments per life that change the traits for good and, with a theme, what the star avoids (pull −1) or seeks (+1). `life.marks = [{ id, day, event, personId?, theme, pull, moves, text, recall, faced }]`. An avoided theme does not occur, in the life or in a day, until a `face_*` or `back_*` event sets `faced`. `life.traits` is how they were born; use `traitsOn(life, day)` for a day. Say a mark with `markText(life, mark, day)`: once `faced`, it is told as something that was (`OVER`). A new mark needs a row in `STAYS` (ui/scenario.js), a new fear or grief also one in `OVER`.
- `relive_*` scenes carry `entry.mark`, and their label is the mark's `recall`.
- **Causes**: `e.why = { id, day, personId?, mark? }`, only when the simulation really has that cause; `whyOf()` makes the sentence, `event.why` in the UI.
- **Ties** (`TIES`): `person.ties = [{ id, day, v }]`; `tieOn(p, day)` is the sum, fading. Below `GRUDGE` they do not speak, until `made_up` or a death (`unsaid`).
- **Heirlooms**: `life.heirlooms = [{ kind, name, made?, history: [{ day, holder, text }] }]`, holder = `star`, `lost`, `gone` or a person id. Events have `e.thing` (its name) and `{thing}` in the headline; scene entries have `entry.thing` (the kind, a model in `render/gear.js`).
- Rows of `STORY_ROWS` have the format of adventures.js plus `fate` (no taste), `story` (only `life.js` starts it), `who=`, `fear=THEME:FROM-TO`, `grief=THEME:FROM-TO` (years since the mark).
- New state for this goes into `s.kept`: a state object with more than 128 fields makes the simulation twice as slow.

## Beds
A set marks a bed with `group.userData.bed = { w, l, y (mattress top), color, second, drop?, ward?, made? }`; `made` is the cover of the empty bed (live) and disappears when somebody lies in it. The director lays one duvet over everybody in the bed; `character.cover(on, holds)` then hides arms and legs, `wrap()` turns a baby into a parcel (always under half a year).

## Music and subtitles
`audio.scene(info)` gets the scene: location, sceneId, pose, tone, event, age, clock, weather, climate, holiday, guest (the person's seed and name). `compose(c)` in ui/score.js is pure and runs in Node: `{ style, title, band, beat, bars, bar() }`, notes `{ t, d, i (instrument), n (MIDI), v, part }`. PRNG offsets 1700000-1899999.
ui/scenario.js is pure too: `makeScript(d)` → the prompt for one scene.

## Extras are people (render/town.js)
`whoIs(life, day, { role, location, place, scene, post, used, rng, sex })` → `{ person: { id, seed, sex, birthDay, name }, kind, since?, real? }`, or null for the hosts. Pure; the director calls it for every `extra:*`, post and musician. `kind`:
staff (keeps the post for years; per town and place) · colleague, boss (fixed for one job; real coworkers first) · classmate (one class per school stage, or university) · regular, passer (170 residents per town, who age along) · stranger (seen once) · old friend, old colleague, ex.
`real` is somebody from `life.people`: also friends up to 900 days before they become one. `origin(life, friend)` = school, university, work or around.

## Adopted children
Event `first_child`/`subsequent_child` with `adopted: true` and `arrived` (age in years on that day, 0.3-7). The person has `adopted`, `metOnDay` = that day and an earlier `birthDay`. Nobody is at a maternity ward, and nothing is said to be born.

## Faces (render/looks.js)
`genes` of a person = the older ones (tone, hair, height, build …) plus `FACE`, all 0..1. `GROUPS`: shape and skin are a blend of both parents; nose, eyes, brows, mouth and ears each come from one of them, with up to 20 % of the other. `faceOf(genes, age, sex, build)` gives the measures (`D.F` in characters.js); genes never change with age, only what they do. Grandparents are made backwards from the parent, so that the parent's features come from one of them. Adopted children have genes of their own. Head width and depth are in `D.headW`, `D.headD`: hats, hair, glasses and beards scale with them, so always use these and never a number.
