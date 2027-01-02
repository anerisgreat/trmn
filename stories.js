// stories.js — how one thing leads to another: what a person never forgets (MARKS), why something happened (CAUSES), what people
// think of each other (TIES), and the things that outlive their owners (HEIRLOOMS). Data and small pure helpers; life.js runs them.
// Imports nothing, so that life.js, schedule.js and the page can all use it.

const YEAR = 365.25;
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ─── EVENTS ───────────────────────────────────────────────────────────────────
// The same table as adventures.js, which reads it. More conditions: fate (taste has no say) · story (never by chance: life.js tells when) ·
//   fear=THEME:FROM-TO (something to get over, so many years later) · grief=THEME:FROM-TO · who=friend,child,parent,grandparent,grandchild ({person}).
export const STORY_ROWS = `
// ── What leaves a mark ──
near_drowning | Under | trouble | 🌊 | -2 | 4-58 | .007 | once fate | For eleven seconds {name} does not know which way is up | Which way is up? @lake swim 30:2 friend,extra:swimmer ; A towel, and nobody says much @lake sit 33:4 parent,friend | str10 hap-6
dog_bite | The Dog Next Door | trouble | 🐕 | -1 | 3-62 | .008 | once fate | It was only playing, says the owner. {name} gets four stitches | It is only playing @street run 32:2 extra:elder ; Four stitches @hospital/room sit 36:3 extra:nurse,parent | str6 hap-4 hp-2
bad_fall | The Top Branch | trouble | 🌳 | -2 | 5-15 | .022 | once fate | {name} was nearly at the top | Nearly at the top @park climb 30:2 friend ; The ceiling of the emergency room @hospital/room lie 34:4 parent,extra:doctor | str7 hap-5 hp-5
first_star | The First Star | growth | 🌠 | 1 | 5-13 | .05 | once fate who=parent | {person} shows {name} where to look, and {name} never stops looking | There. No, left of the chimney @home/yard telescope 62:5 parent | hap5 kno3 bond4
no_recipe | Without a Recipe | growth | 🥣 | 1 | 5-22 | .05 | once fate who=grandparent | {person} shows {name} how it is done. Nothing is written down | A pinch, and never how much @home/kitchen cook 30:6 grandparent ; It looks right @home/kitchen sit_eat 37:3 grandparent | hap5 cook6 bond4
kind_stranger | A Stranger's Umbrella | good | ☂️ | 1 | 7-70 | .022 | once fate | Somebody gives {name} an umbrella, and is gone before the thank you | Take it, I live just there @street talk 34:2 extra:adult | hap4 kar6 lon-3

// ── Getting over it ──
face_water | Up to the Knees | growth | 🌊 | 2 | 10-88 | .05 | once fate fear=water:5-70 | {name} stands in the lake again. First the feet, then the knees, then all of it | First the feet @lake think 30:2 ; Then all of it @lake swim 32:4 friend | hap10 str-6 pur4
face_water_child | Nobody Lets Go | family | 🛟 | 2 | 22-70 | .4 | once fate kids who=child fear=water:5-70 | {name} teaches {person} to swim, and one of them is not afraid | One of us is not afraid @swimming_pool swim 32:6 child | hap12 str-5 bond6 pur5
face_dogs | An Old Dog | growth | 🐕 | 1 | 10-90 | .08 | once fate fear=dogs:4-70 | An old dog puts its head on {name}'s knee. Neither of them moves for an hour | Neither of them moves @park sit 32:4 extra:elder | hap8 str-4
face_heights | The View from Up Here | growth | 🗼 | 2 | 14-84 | .07 | once fate fear=heights:5-70 | A hundred and nine steps, and {name} looks down | Do not look down @lighthouse climb 28:3 friend ; Looking down, after all @lighthouse think 32:3 friend | hap10 str-5 pur4
face_stage | Four Minutes at the Microphone | growth | 🎤 | 2 | 16-86 | .08 | once fate fear=stage:5-70 | {name} walks up to a microphone, and every word is still there | Every word is still there @community_hall talk 48:4 friend,extra:elder,extra:adult | hap10 str-5 pur4
face_road | Behind the Wheel Again | growth | 🚗 | 1 | 19-82 | .2 | once fate car fear=road:1-60 | {name} drives once around the block. Then once more, for the radio | Once around the block @car sit_drive 30:3 | hap7 str-5
back_water | On the Water Again | family | ⛵ | 1 | 14-92 | .14 | once fate grief=water:1-40 | {name} goes out on the water again, for {person} | There is room for two @boat sit 26:7 friend | hap8 str-5 pur5
back_hills | The Old Path | family | 🥾 | 1 | 14-88 | .14 | once fate grief=hills:1-40 | {name} walks the old path again, for {person} | The bench at the top @mountain walk 24:7 friend | hap8 str-5 pur5
back_music | The Second Seat | family | 🎼 | 1 | 14-94 | .14 | once fate grief=music:1-40 | {name} goes to a concert again. The next seat has a coat on it, for {person} | A coat on the next seat @concert sit 54:6 | hap8 str-5 pur5
back_table | The Good Dish | family | 🍲 | 1 | 14-94 | .14 | once fate grief=table:1-40 | {name} cooks it again, the way {person} liked it | The way it was always done @home/kitchen cook 46:5 ; One plate too many @home/dining_room sit_eat 52:3 spouse,children | hap8 str-5 pur5

// ── Between people ──
helped_through | Somebody Comes Over | social | 🫂 | 1 | 13-95 | 0 | story | {person} comes over with soup, and does not ask | Soup, and no questions @home/living_room talk 46:5 friend | hap5 lon-10 str-4
favour_returned | The Other Way Round | social | 🤝 | 1 | 14-95 | 0 | story | This time it is {person} who needs somebody, and {name} is there first | This time it is the other way round @friend_home talk 42:5 friend | hap4 kar5 lon-4 pur3
money_lent | Until the First | social | 💶 | 0 | 20-84 | 0 | story | {person} asks for money, only until the first. {name} does not ask which first | Only until the first @cafe talk 36:3 friend | wea-3 kar3
money_back | An Envelope | social | ✉️ | 1 | 20-95 | 0 | story | {person} pays it all back, in an envelope, with a cake | It is all in there, and a cake @home/hallway talk 46:2 friend | hap6 wea3
money_gone | About the Money | trouble | 💸 | -1 | 20-95 | 0 | story | {name} brings up the money. {person} brings up something else | It was never about the money @cafe talk 36:3 friend ; It was about the money @home/living_room think 46:2 | hap-5 str5
not_at_funeral | The Missing Coat | family | 🧥 | -1 | 14-95 | 0 | story | Everybody came. {person} did not | Everybody else signed the card @home/living_room think 44:3 | hap-4 lon5
made_up | Without an Umbrella | social | 🌦️ | 1 | 12-96 | 0 | story | {name} stands at {person}'s door and has forgotten the speech | I had a speech @friend_home talk 42:4 friend ; Same table, same two cups @friend_home sit_drink 47:3 friend | hap5 lon-7 str-3
empty_chair | An Empty Chair | family | 🪑 | -1 | 16-90 | 0 | story | {person} gets married. {name} hears about it at the bakery | Congratulations, they say @bakery think 20:2 extra:baker ; A card, unsent @home/desk write 46:3 | hap-7 bond-4
unsaid | Something Left to Say | family | 🕯️ | -2 | 16-99 | 0 | story | {name} had meant to call {person} | The number is still in the phone @home/living_room phone 50:3 | hap-6 str3

// ── Things that outlive us ──
heirloom_given | It Is Yours Now | family | 🎁 | 1 | 5-99 | 0 | story | {thing} belongs to {name} now | Careful, it is older than all of us @home/living_room think 44:3 | hap4 bond4 pur2
heirloom_gone | Who Gets It | family | 📦 | -1 | 14-95 | 0 | story | {person} takes {thing}. It is not about the thing | It is not about the thing @home/living_room talk 42:3 sibling | hap-5 bond-5 str3
heirloom_lost | It Was Right Here | trouble | 🔍 | -1 | 8-97 | 0 | story | {thing} is gone. {name} looks in every pocket twice | Every pocket, twice @home/bedroom crawl 42:3 | hap-5 str3
heirloom_found | In the Lining | good | 🧵 | 2 | 9-98 | 0 | story | {thing} was in the house the whole time | It was here the whole time @home/attic cheer 40:3 | hap10 pur3
heirloom_found_by | Small Hands | family | 🔎 | 2 | 45-99 | 0 | story | {person} finds {thing}, and asks what it is | What is this? @home/attic talk 38:3 grandchild ; The whole story, from the start @home/living_room talk 44:5 grandchild | hap12 bond7 pur5
heirloom_mended | Good as Old | project | 🔧 | 1 | 16-96 | 0 | story | {name} has {thing} repaired, and it works again, nearly | Nearly as good as old @workshop think 30:4 extra:mechanic | hap5 pur2
heirloom_passed | It Is Yours | family | 🎀 | 2 | 58-99 | 0 | story kids | {name} gives {thing} to {person}, and tells where it has been | Where it has been @home/living_room talk 44:5 child ; Wrapped in a tea towel @home/hallway hug 51:2 child | hap6 bond6 pur5
heirloom_passed_on | One Generation Further | family | 🎀 | 2 | 60-99 | 0 | story | {name} gives {thing} to {person}, who has asked about it for years | Can I hold it? @home/living_room talk 44:5 grandchild | hap7 bond6 pur5
`;

// ─── THEMES ───────────────────────────────────────────────────────────────────
// What belongs together: events and scenes by name, and places. Who is afraid of water keeps away from all of it.
const T = (ids, at) => ({ ids, at });
export const THEMES = {
  water: T(/swim|sail|boat|surf|canoe|scuba|ferry|cruise|whale|strait|tide_pool|vacation_beach|big_catch|ice_fishing|diving|beach_cleanup/, /^(lake|river|beach|boat|harbour|pier|swimming_pool)$/),
  hills: T(/climb|summit|big_wall|hik|sunrise_hike|vacation_mountains|ski_trip|pilgrimage/, /^(mountain|ski_slope)$/),
  heights: T(/climb|summit|big_wall|balloon|flying_|solo_flight|skydive|zip_line|rollercoaster|ferris|lighthouse|treehouse/, /^(mountain|lighthouse|climbing_gym|rooftop)$|treehouse$/),
  stage: T(/open_mic|comedy_set|choir|recital|keynote|stage|amateur_play|opening_night|band_gig|karaoke|tv_quiz|poetry_reading|dance_show|school_play|busking/, /^(school\/stage|karaoke)$/),
  music: T(/concert|choir|band|busking|opera|recital|record_release|festival|disco/, /^(concert|music_room|festival)$/),
  table: T(/cook|recipe|sourdough|bread|grape|berry|restaurant_star|pancake/, /^(bakery)$/),
  sky: T(/meteor|eclipse|northern|counting_stars|telescope|stargaz|desert_night/, /^observatory$/),
  dogs: T(/dog/, null), road: T(/road_trip|old_car|teach_drive|car_trip/, null),
  help: T(/volunteer|soup_kitchen|repair_cafe|blood_donation|beach_cleanup|animal_shelter|good_deed|marshal/, null),
  teach: T(/school_talk|mentor|tutor|night_class|language|night_school/, null),
  travel: T(/vacation_abroad|ancestral|study_abroad|pilgrimage|night_train|road_trip/, /^(abroad\/|train$)/),
};
export const inTheme = (theme, id, location = '') => { const t = THEMES[theme]; return !!t && (t.ids.test(id) || !!t.at && t.at.test(location)); };
/** How a theme is spoken of: [what somebody keeps away from, what somebody loves]. */
const NAMES_OF = { water: 'the water', hills: 'the hills', music: 'a concert', table: 'the old recipes' };

// ─── MARKS ────────────────────────────────────────────────────────────────────
// What stays for good. [id, events, chance, theme, pull (-1 keeps away, +1 is drawn to it), how it changes somebody, what the hosts say, what they think of later, ages?]
// O C E A N: the big five · R resilience · M ambition. One in every 400 days at most, ten in a life.
const M = (id, on, chance, theme, pull, moves, text, recall, ages = [3, 120]) => ({ id, on: new RegExp(`^(${on})$`), chance, theme, pull, moves, text, recall, ages });
export const MARKS = [
  M('fear_water', 'near_drowning', 0.85, 'water', -1, { N: 0.08, O: -0.03 }, '{name} has kept away from water since that day at the lake.', 'The lake, from below'),
  M('fear_dogs', 'dog_bite', 0.8, 'dogs', -1, { N: 0.05 }, '{name} has crossed the street for every dog since the one next door.', 'Somewhere, a dog barks'),
  M('fear_heights', 'bad_fall', 0.8, 'heights', -1, { N: 0.06, O: -0.03 }, 'Since the fall from that tree, {name} stays on the ground.', 'That last branch'),
  M('fear_stage', 'stage_fright', 0.7, 'stage', -1, { E: -0.08, N: 0.05 }, '{name} once forgot every word, and has not stood on a stage since.', 'The cough in the front row'),
  M('fear_road', 'car_crash', 0.4, 'road', -1, { N: 0.07 }, 'Since the crash, {name} takes the bus where others drive.', 'The sound of that corner', [18, 90]),
  M('lost_child', 'child_death', 1, '', 0, { N: 0.15, E: -0.1, R: -0.08 }, 'There is a before and an after in this life. {person} is the line between them.', 'A small coat on a hook'),
  M('lost_love', 'partner_death', 0.85, '', 0, { E: -0.07, N: 0.05, A: 0.04 }, '{name} still lays two plates now and then, since {person} died.', 'Two plates'),
  M('now_the_adult', 'family_member_death', 0.5, '', 0, { C: 0.06, N: 0.03 }, 'Since {person} died, {name} is the one the others call.', 'A voice, giving advice', [14, 70]),
  M('let_down', 'affair', 0.7, '', 0, { A: -0.12, N: 0.05 }, '{name} has asked one question more than other people do, ever since the affair.', 'Something about that evening'),
  M('on_my_own', 'divorce', 0.5, '', 0, { A: -0.04, R: 0.06, E: -0.03 }, 'The divorce taught {name} to cook for one and to sleep in the middle.', 'The keys on the table'),
  M('parents_split', 'parents_divorce', 0.75, '', 0, { A: -0.05, C: 0.06, N: 0.05 }, '{name} has had a bag packed, just in case, since the parents split up.', 'Two front doors'),
  M('burnt_hand', 'business_failure', 0.7, '', 0, { M: -0.12, C: 0.05 }, '{name} once lost a whole company, and reads the small print now.', 'The sign coming down'),
  M('phone_off', 'burnout', 0.75, '', 0, { M: -0.12, R: 0.04 }, 'Since the burnout, the phone is off after six. {name} means it.', 'An office with the lights on'),
  M('not_needed', 'job_loss', 0.25, '', 0, { M: -0.05, N: 0.05 }, '{name} has never again put a plant on a desk, since that first box.', 'A box with a plant in it'),
  M('came_through', 'therapy', 0.5, '', 0, { R: 0.1, N: -0.06 }, '{name} once went to talk, every Tuesday for a year. It is holding up well.', 'That chair, on Tuesdays', [15, 95]),
  M('one_day', 'addiction_recovery', 0.9, '', 0, { R: 0.12, C: 0.07 }, '{name} counts the days since then. All of them.', 'One day, and then one day'),
  M('second_time', 'cancer_remission', 0.9, '', 0, { O: 0.08, A: 0.06, N: -0.05 }, '{name} has been early for everything since the illness, and late for nothing that matters.', 'The word “clear”'),
  M('break_in', 'burglary', 0.4, '', 0, { N: 0.07, A: -0.03 }, '{name} checks the door twice now, since the break-in.', 'An open door'),
  M('unsaid_word', 'unsaid', 1, '', 0, { A: 0.1, N: 0.04 }, '{name} calls people back the same day now. There was one call too late.', 'One call, too late'),
  M('new_parent', 'first_child', 0.7, '', 0, { A: 0.06, C: 0.05 }, '{name} has driven more slowly since {person} arrived.', 'How small the hands were'),
  M('held_by', 'marry', 0.35, '', 0, { N: -0.03, A: 0.03 }, '{name} worries less since {person} said yes.', 'The cake, seconds before'),
  M('small_again', 'grandchild_born', 0.3, '', 0, { N: -0.05, O: 0.04 }, '{name} sits on floors again, since {person} was born.', 'A very small yawn'),
  M('somebody_noticed', 'favourite_teacher', 0.75, 'teach', 1, { M: 0.03, O: 0.06 }, 'A teacher once noticed {name}. {name} has been noticing others ever since.', 'A red pen that wrote “good”'),
  M('not_alone', 'best_friend', 0.6, '', 0, { E: 0.06, N: -0.03 }, '{name} found out early what it is to have {person} on your side.', 'Two bicycles on the grass'),
  M('sky_love', 'first_star', 0.9, 'sky', 1, { O: 0.07 }, '{name} has looked up on every clear night since {person} showed the way.', 'Left of the chimney'),
  M('table_love', 'no_recipe', 0.85, 'table', 1, { C: 0.04, A: 0.04 }, '{name} cooks without a recipe. That was {person}.', 'Until it looks right'),
  M('umbrella', 'kind_stranger', 0.85, 'help', 1, { A: 0.1 }, 'Somebody once gave {name} an umbrella. {name} has been giving them away ever since.', 'An umbrella, and no name'),
  M('carried', 'helped_through', 0.35, '', 0, { A: 0.06, R: 0.05 }, 'When things were bad, {person} came. {name} does that for others now.', 'Soup, and no questions'),
  M('water_love', 'sail_lesson|own_boat', 0.5, 'water', 1, { O: 0.05 }, 'Since the first time at sea, {name} reads the wind before the news.', 'Which way the wind is'),
  M('applause', 'choir_solo|first_goal|sports_win', 0.4, 'stage', 1, { E: 0.07 }, '{name} heard a whole hall clap once, and has walked a little taller since.', 'The whole hall, clapping', [5, 30]),
  M('far_away', 'gap_year|study_abroad', 0.6, 'travel', 1, { O: 0.08, R: 0.03 }, '{name} came back from that year with one bag less and one language more.', 'Another city, in the morning'),
  M('said_it', 'coming_out', 0.9, '', 0, { N: -0.07, E: 0.05 }, '{name} said it out loud once, and everything after that was easier.', 'Saying it out loud'),
  M('did_it', 'lifelong_dream', 0.9, '', 0, { N: -0.05, M: -0.04 }, '{name} did the one big thing. What came after is a present.', 'That it really happened'),
];
/** Somebody died with whom a place was shared: [what the star does no more]. Made by life.js, not by MARKS. */
export const GRIEF = Object.fromEntries(Object.entries(NAMES_OF).map(([theme, what]) => [theme, { id: `grief_${theme}`, theme, pull: -1, moves: { N: 0.03 },
  text: { water: '{name} has not been out on the water since {person} died.', hills: '{name} has not walked the old path since {person} died.', music: '{name} has not been to a concert since {person} died.', table: '{name} has not cooked the old dishes since {person} died.' }[theme],
  recall: { water: 'Two people in a boat', hills: 'The bench at the top', music: 'The seat on the left', table: 'How the kitchen smelled' }[theme] }]));
/** What is said about a fear or a grief once it is over. By mark id; the others never end. */
export const OVER = {
  fear_water: '{name} kept away from water for years, and then went back in.',
  fear_dogs: '{name} used to cross the street for every dog. Not any more.',
  fear_heights: '{name} stayed on the ground for years after that fall, and then climbed up again.',
  fear_stage: '{name} once forgot every word, and went back to the microphone all the same.',
  fear_road: 'After the crash, {name} took the bus for a long time, and then drove again.',
  grief_water: '{name} did not go out on the water for years after {person} died. Then came one good day for it.',
  grief_hills: '{name} left the old path alone for years after {person} died, and walks it again now.',
  grief_music: '{name} went to no concert for years after {person} died, and goes again now.',
  grief_table: '{name} did not cook the old dishes for years after {person} died. They are back on the table.',
};
export const OVERCOME = { N: -0.05, R: 0.06 };        // what it does to somebody to have got over it

const TRAITS = { O: 'openness', C: 'conscientiousness', E: 'extraversion', A: 'agreeableness', N: 'neuroticism', R: 'resilience', M: 'ambition' };
/** Change traits in place. Young people are changed most. */
export function shift(t, moves, age) {
  const k = age < 25 ? 1.2 : age < 60 ? 1 : 0.7;
  for (const m in moves) { const key = TRAITS[m]; if (t[key] === undefined) continue; t[key] = Math.min(1, Math.max(0, t[key] + moves[m] * k)); if (m === 'E') t.introversion = 1 - t.extraversion; }
  return t;
}
/** Who somebody is on that day: born like this, and then changed by what happened. `life.traits` is what they were born with. */
export function traitsOn(life, day) {
  const marks = (life.marks || []).filter(m => m.day <= day); if (!marks.length) return life.traits;
  const t = { ...life.traits }, steps = marks.flatMap(m => [[m.day, m.moves], ...(m.faced != null && m.faced <= day ? [[m.faced, OVERCOME]] : [])]).sort((a, b) => a[0] - b[0]);
  for (const [d, moves] of steps) shift(t, moves, d / YEAR); return t;
}
export const marksOn = (life, day) => (life.marks || []).filter(m => m.day <= day);
/** Themes that somebody keeps away from, or is drawn to, on that day: { water: -1 }. */
export function pullsOn(life, day) { const out = {}; for (const m of marksOn(life, day)) if (m.theme) { if (m.pull < 0 && !(m.faced <= day)) out[m.theme] = -1; else if (m.pull > 0) out[m.theme] ??= 1; } return out; }

// ─── CAUSES ───────────────────────────────────────────────────────────────────
// Only what the simulation really does: each of these makes the other more likely in life.js. effect: [[cause, within days]…]
export const CAUSES = {
  divorce: [['affair', 900]], reconciliation: [['affair', 900]], affair: [['midlife_crisis', 900]], career_change: [['burnout', 500], ['midlife_crisis', 500]], sabbatical: [['burnout', 400]],
  therapy: [['burnout', 200], ['depression_episode', 800]], addiction_recovery: [['therapy', 500]], cancer_remission: [['cancer_diagnosis', 4000]], sibling_peace: [['sibling_fallout', 9000]], inheritance: [['family_member_death', 200]],
  volunteer_award: [['volunteer_work', 4000]], honeymoon: [['marry', 30]], funeral: [],
};
// What grows out of a bad or a hard time: [which feeling, from which value on]. The event that weighs most on that day is the cause.
export const DRIVEN = { burnout: ['stress', 42], heart_attack: ['stress', 50], addiction_onset: ['stress', 45], depression_episode: ['happiness', 42], helped_through: ['happiness', 50] };

const ago = n => (n < 1 ? 'the same day' : n < 2 ? 'the day before' : n < 14 ? `${Math.round(n)} days earlier` : n < 60 ? `${Math.round(n / 7)} weeks earlier` : n < 700 ? `${Math.round(n / 30.4)} months earlier` : `${Math.round(n / YEAR)} years earlier`);
const firstOf = p => (typeof p?.name === 'string' ? p.name.split(' ')[0] : p?.name?.first || '');
export const fill = (life, text, personId, thing) => text.replaceAll('{name}', life.name.first).replaceAll('{person}', firstOf(life.people.get(personId)) || 'somebody').replaceAll('{thing}', thing ?? 'it');
/** Is this fear or grief over on that day? */
export const isOver = (m, day) => m.faced != null && m.faced <= day;
/** What the show says about a mark on that day: a fear that is over is told as something that was. */
export const markText = (life, m, day) => fill(life, isOver(m, day) && OVER[m.id] || m.text, m.personId);
/** One sentence on why it happened, or ''. `nameOf(id)`: the title of an event. */
export function whyOf(life, day, e, nameOf) {
  const w = e.why; if (!w) return '';
  if (w.mark) { const m = life.marks.find(x => x.id === w.mark); return m ? markText(life, m, day) : ''; }
  const who = firstOf(life.people.get(w.personId)), when = ago(day - w.day);
  if (/death$/.test(w.id) && who) return `It goes back to the death of ${who}, ${when}.`;
  const said = { affair: 'the affair', burnout: 'the burnout', midlife_crisis: 'the midlife crisis', divorce: 'the divorce', depression_episode: 'the dark months', cancer_diagnosis: 'the diagnosis', job_loss: 'the lost job', helped_through: `the evening ${who} came over`, money_lent: `the money for ${who}`, money_gone: 'the money', friend_quarrel: `the quarrel with ${who}`, sibling_fallout: `the day they stopped speaking`, not_at_funeral: `the funeral ${who} did not come to`, family_illness: 'the illness in the family' }[w.id];
  return `It goes back to ${said ?? `“${nameOf(w.id)}”`}, ${when}.`;
}

// ─── TIES ─────────────────────────────────────────────────────────────────────
// What an event does between the star and its person, and how the cast list puts it: id: [change, words].
export const TIES = {
  friend_quarrel: [-24, 'said something that stuck'], sibling_fallout: [-45, 'not speaking'], sibling_peace: [50, 'speaking again'], best_friend: [22, 'best friends since school'], rekindled_friendship: [24, 'found each other again'],
  affair: [-40, 'not forgiven yet'], reconciliation: [30, 'trying again'], wedding_anniversary: [4, ''], sibling_wedding: [8, 'gave the speech at the wedding'], helped_through: [30, 'came when it was bad'], favour_returned: [16, 'even now'],
  money_lent: [-3, 'owes some money'], money_back: [14, 'paid it all back'], money_gone: [-34, 'the money is still a subject'], not_at_funeral: [-30, 'did not come to the funeral'], made_up: [45, 'made up'], empty_chair: [-12, 'was not invited'],
  heirloom_gone: [-16, 'has the thing from home'], heirloom_passed: [14, 'has it now'], heirloom_passed_on: [14, 'has it now'], heirloom_found_by: [12, 'found it'], face_water_child: [14, 'learned to swim together'], child_wedding: [5, ''], birthday_forgotten: [-10, 'forgot the birthday'],
};
const HALF = { bad: 5 * YEAR, good: 12 * YEAR };      // a grudge fades faster than a kindness
const felt = (x, day) => x.v * 0.5 ** ((day - x.day) / (x.v < 0 ? HALF.bad : HALF.good));
/** What lies between the star and this person: below -12 is a grudge, above 25 a bond. */
export function tieOn(p, day) { let n = 0; for (const x of p.ties || []) if (x.day <= day) n += felt(x, day); return n; }
/** The one thing that weighs most now: { id, day, v, words } or null. */
export function tieWhy(p, day) {
  let best = null; const sum = tieOn(p, day); for (const x of p.ties || []) if (x.day <= day) { const f = felt(x, day); if (Math.sign(f) === Math.sign(sum) && Math.abs(f) >= 7 && (!best || Math.abs(f) > Math.abs(best.f))) best = { ...x, f, words: TIES[x.id]?.[1] || '' }; }
  return best;
}
export const GRUDGE = -12;

// ─── HEIRLOOMS ────────────────────────────────────────────────────────────────
// kind (a model in render/gear.js) → what it is called, and where the first owner had it from.
export const HEIRLOOMS = {
  pocket_watch: ['pocket watch', ['bought with the first wages', 'won at cards, and never explained', 'a present for forty years on the railway', 'found on a bench, and asked about for a year']],
  music_box: ['music box', ['carried over the border in a boot', 'bought on a honeymoon', 'made by a neighbour who never said much', 'the only thing saved from a flood']],
  compass: ['compass', ['brought back from the sea', 'swapped for a bicycle', 'a present from a captain', 'used once, and it was wrong']],
  fountain_pen: ['fountain pen', ['used for every letter to one person', 'bought for a book that was never written', 'a prize for handwriting', 'borrowed from a bank in 1950']],
  tea_pot: ['teapot', ['the last of a set of twelve', 'a wedding present nobody liked at first', 'bought from a man with a cart', 'glued twice, and proud of it']],
  recipe_book: ['recipe book', ['written in three languages', 'started in a cold winter', 'with one page that nobody can read', 'copied by candlelight']],
  pocket_knife: ['pocket knife', ['traded for a hat', 'a present for being brave at the dentist', 'sharpened every Sunday', 'bought at a fair, for too much']],
  chess_king: ['chess king', ['all that is left of the set', 'carved on a long voyage', 'from the one game that was won', 'found in a garden, without its queen']],
};
export const MADE = { family_quilt: ['quilt', 'quilt'], ship_in_bottle: ['ship_bottle', 'ship in the bottle'], restore_clock: ['mantel_clock', 'clock'], memoir: ['book', 'book'] };
/** The things that are in the star's hands on that day. */
export const heirloomsOn = (life, day) => (life.heirlooms || []).filter(x => x.history.findLast(h => h.day <= day)?.holder === 'star');
export { hash };
