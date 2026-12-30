// occasions.js — the real calendar: which holiday it is for the viewer today, and what Dot and Gus have to say about it. And birthdays.
// Lines are written as in quips.js: one row per exchange, "a | b" for two voices. scripts/check-specials.mjs reads them all.
// `solemn` days have no lines and no adverts: the show simply goes on, quietly.
import { pool } from './quips.js';

const at = (ms, plus = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus, 12); };
const formats = {}, inCalendar = (cal, d) => { try { const p = (formats[cal] ??= new Intl.DateTimeFormat(`en-u-ca-${cal}`, { day: 'numeric', month: cal === 'hebrew' ? 'long' : 'numeric' })).formatToParts(d), of = t => p.find(x => x.type === t)?.value; return `${of('day')} ${of('month')}`; } catch { return ''; } };
/** Easter Sunday (Gregorian): [month, day]. */
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return [Math.floor(n / 31), n % 31 + 1]; }
const LUNAR = { 2027: '2-6', 2028: '1-26', 2029: '2-13', 2030: '2-3' };       // the libraries are a day off in 2027
const DIWALI = { 2027: '10-29', 2028: '10-17', 2029: '11-5', 2030: '10-26' };
// Jewish and Muslim days begin the evening before.
const EVENING = 18;

/** [id, name, what the card says, decoration of the studio, when, lines]. When: 'month-day', 'hebrew day month', … or a function of a date at noon. The first that fits counts. */
const DAYS = [
  ['memorial', '', '', '', d => { const h = inCalendar('hebrew', d); return /^(26|27|28) Nisan$|^[2-5] Iyar$|^9 Av$|^10 Tishri$/.test(h) || h === '10 Av' && d.getDay() === 0; }, null],
  ['newyearseve', 'New Year’s Eve', 'The year is nearly used up. Dot and Gus are still at the desk.', 'party', '12-31', `
    One more night of this year. | Is there a next one? | They ordered one.
    I have made a list for the new year. | What is on it? | A better list.
    At midnight we all shout. | Why? | So that the year knows where to go.
    I will be asleep by ten. | You said that last year. | I was right last year.
    Ten, nine, eight. | It is not time yet, Gus. | I am practising.
    What was your best moment this year? | The sandwich in March. | Mine too. I ate the other half.
    We should thank the viewers. | All of them? | There is time. Thank you, you.`],
  ['newyear', 'New Year’s Day', 'A brand new year. Nobody has spilled anything on it yet.', 'party', '1-1', `
    Happy New Year. | It looks just like the old one. | Give it a minute.
    I promised to walk more this year. | How is it going? | I walked to the desk.
    A new year, and the same chairs. | I asked for new chairs. | You asked for a cushion.
    What do we do with the old calendar? | I keep them all. | Why? | Somebody has to.
    Everybody starts again today. | {name} just had breakfast. | Exactly.
    I wrote the wrong year on a form. | It is only the first day. | It was the first form.`],
  ['valentine', 'Valentine’s Day', 'Love is in the air. It has been cleared with the studio.', 'hearts', '2-14', `
    I got a card today. | Who from? | It says "from the whole crew". It is one signature.
    Roses at the desk. | They are plastic. | So they will last, Dot.
    Did you ever write a love letter? | One. I sent it to the wrong house. | And? | Lovely people.
    Love is on every channel tonight. | Is it on ours? | We will see. We always see.
    I had dinner for two. | Who came? | Nobody. I was hungry.`],
  ['leapday', 'The extra day', 'It is 29 February. This day does not count, so be careful.', 'party', '2-29', `
    A day that is not there in other years. | Do we get paid for it? | Do not ask them that.
    I know somebody who was born today. | How old are they? | Eleven. They have grandchildren.
    Whatever we do today, it was not in the plan. | Nothing ever is.
    See you again on this day in four years. | I will wear the same tie.`],
  ['women', 'Women’s Day', 'To every woman on this show, and to the ones who write it all down.', 'flowers', '3-8', `
    Flowers on the desk today. | From me. | From the budget. | From me, through the budget.
    My mother fixed the first camera on this show. | With what? | With a spoon. It still works.
    Who runs this place, Gus? | You do. | I wanted to hear it.
    Half the world has a day today. | Only one? | I have written a letter about that.`],
  ['pi', 'Pi Day', 'It is 3.14 today. There is pie.', 'pie', '3-14', `
    Three point one four. | One five nine. | Stop there, Gus. You always go on.
    It is Pi Day. | I heard "pie day". I brought pie. | Nobody is angry about that.
    The table is round. | The desk is a curve. | The pie is gone. | That was round as well.
    How long is the number? | It never ends. | Like the show. | Like the show.`],
  ['fool', 'The first of April', 'Do not believe anything today. This card is real, though.', 'odd', '4-1', `
    Somebody glued my cup to the desk. | That is terrible. | You have glue on your sleeve, Gus.
    From tomorrow this show is about a duck. | Really? | I have met the duck.
    They told me I was on camera all day. | You are on camera all day. | They got me again.
    There is no star. It was all a joke. | Gus. | Sorry. There is a star.
    I put salt in the sugar. | I put sugar in the salt. | Then nothing has happened.`],
  ['purim', 'Purim', 'Everybody is somebody else today. Watch the hats.', 'masks', 'hebrew 14 Adar|14 Adar II', `
    Who are you dressed up as? | You. | That is my jacket. | It is a good costume.
    I got a basket with sweets. | Where are the sweets? | I got a basket.
    I came as a cameraman. | The cameraman came as you. | So who is filming?
    Three-cornered biscuits today. | How many did you have? | Nine corners. | That is three. | No. Nine.
    Make some noise. | We are on air. | Then make it into the microphone.`],
  ['passover', 'Passover', 'Set another chair. There is always somebody who did not say they were coming.', 'flowers', d => /^(15|21) Nisan$/.test(inCalendar('hebrew', d)), `
    The dinner started at seven. | When does it end? | That was one of the four questions.
    I found the hidden piece. | It is a children's game, Gus. | I hid it, too.
    No bread at the desk this week. | I found a crumb. | Do not say that on air.
    Who opened the door? | It is for a guest. | Did he come? | The glass is a little emptier. It was me.
    I have been cleaning since Tuesday. | And? | I found my other glove.`],
  ['easter', 'Easter', 'There are eggs in this studio. We have found some of them.', 'eggs', d => { const [m, n] = easter(d.getFullYear()); return d.getMonth() + 1 === m && d.getDate() === n; }, `
    I hid twelve eggs. | How many did they find? | Nine. It is getting warm in here.
    A rabbit that brings eggs. | Who checked that story? | It was in the script.
    I ate the ears first. | Everybody eats the ears first. | It cannot hear us now.
    Is that chocolate on the script? | It was a long meeting.`],
  ['eid', 'Eid', 'Eid Mubarak. New clothes, a full house and far too many sweets.', 'lanterns', d => /^1 10$|^10 12$/.test(inCalendar('islamic-umalqura', d)), `
    Eid Mubarak, everybody. | I got new shoes for it. | They squeak. | They are festive.
    There is a tray of sweets in the corridor. | There was a tray in the corridor.
    The whole street is visiting the whole street. | Then who is at home? | Everybody. In turns.
    My neighbour sent a plate over. | What did you send back? | The plate. It took me an hour to eat it empty.`],
  ['lagbaomer', 'Lag BaOmer', 'There is a fire on every corner tonight. On purpose.', 'fire', 'hebrew 18 Iyar', `
    Something is burning. | It is a bonfire. | It is the props department. | They brought potatoes.
    I put a potato in the fire. | When is it ready? | It was ready in the year I put it in.
    My jacket will smell of smoke for a week. | It is better than before.
    The children have been collecting wood for a month. | We are missing a door, by the way.`],
  ['shavuot', 'Shavuot', 'Cheesecake. That is the whole message.', 'flowers', 'hebrew 6 Sivan', `
    Cheesecake for breakfast. | Is that allowed? | Today it is nearly the law.
    How many kinds of cheesecake are there? | I am at four. | It is nine in the morning.
    They read all night today. | I tried that. | What did you read? | The first page. Many times.
    White shirts everywhere. | And cheesecake. | I see a problem coming.`],
  ['longest', 'The longest day', 'The sun stays up late today. We asked it to.', 'flowers', '6-21', `
    The longest day of the year. | They pay us by the day. | I have thought about that.
    It is still light. | It was light an hour ago. | It is getting a little silly.
    Somewhere it is the shortest day. | Poor them. | They finish early.
    I got sunburnt in here. | There is no window in here. | It is a very strong lamp.`],
  ['love', 'Tu B’Av', 'The other day of love. White clothes, and a full moon if the studio can manage.', 'hearts', 'hebrew 15 Av', `
    Another day of love? | This one is older. | So am I. I can wait.
    You have to wear white and dance in a field. | We have a carpet. | That will do.
    The moon is full tonight. | We changed the bulb. | Do not tell them that, Gus.
    I danced once under a moon like this. | With whom? | A lamp post. It led.`],
  ['roshhashanah', 'Rosh Hashanah', 'A sweet new year. The honey is already on the desk. And on the script.', 'apples', d => /^[12] Tishri$/.test(inCalendar('hebrew', d)), `
    A good and sweet year. | There is honey on my papers. | Then it has started.
    Apples and honey. | I have the honey. | Where are the apples? | I have the honey.
    That is the second new year I have had this year. | Did the first one work? | I kept the receipt.
    I sent everybody a card. | What did you write? | "Good year". Then I ran out of card.
    What do you wish for {name}? | A quiet year. | And for us? | Not too quiet.`],
  ['sukkot', 'Sukkot', 'We have moved the desk outside. Nearly outside.', 'leaves', d => /^(15|16|17|18|19|20|21|22) Tishri$/.test(inCalendar('hebrew', d)), `
    We are sitting under leaves tonight. | One fell in my tea. | That is part of it.
    You can see the stars through the roof. | Those are the studio lights. | Let me have this.
    Who built this hut? | I did. | Is it safe? | It is temporary, Dot. So is everything.
    A guest every evening this week. | Who is it tonight? | The man who checks the hut.
    It is raining into the soup. | More soup.`],
  ['halloween', 'Halloween', 'There is something behind the curtain. It is the curtain man.', 'pumpkins', '10-31', `
    Somebody knocked at the studio door. | What did they want? | My lunch. I gave it to them.
    I carved a pumpkin. | It looks like you. | I used a mirror.
    Are you scared of the dark? | No. | They are going to turn off the lights. | Which ones?
    I came as a ghost. | You came as a sheet. | The ghost is late.
    There is a skeleton in the wardrobe. | It is from the school scene. | It waved.`],
  ['diwali', 'Diwali', 'The festival of lights. We have switched on all of ours.', 'lanterns', d => { const [m, n] = (DIWALI[d.getFullYear()] || '0-0').split('-'); return d.getMonth() + 1 === +m && d.getDate() === +n; }, `
    So many lights tonight. | I counted them. | How many? | I had to blink.
    There are sweets in a box on the desk. | There is a box on the desk.
    The electrician is crying. | Is it the bill? | It is the beauty. And the bill.
    Every window in the street has a light in it. | Ours has four hundred.`],
  ['television', 'World Television Day', 'Today is about television. So is every other day in here.', 'party', '11-21', `
    It is our day today. | Do we get flowers? | We get an extra camera.
    What did people do before television? | They looked at each other. | Live?
    My first television was a box with a hole. | What was on? | My brother.
    Somebody out there is watching. | How many? | At least you. Hello, you.`],
  ['hanukkah', 'Hanukkah', 'Candle number {n} tonight. The fire department knows.', 'candles', d => hanukkah(d) > 0, `
    Another candle. | How many is that? | One more than yesterday. That is how it works.
    I have eaten six doughnuts. | One for each candle? | One for each minute.
    The little top stopped. | What did you win? | A chocolate coin. | Spend it wisely. | I ate it wisely.
    Put them by the window, so that people can see. | We are on television, Dot. | By the window, Gus.
    The oil was for one day. | And it lasted eight. | I say that about my jacket.
    Something smells of frying. | It is the whole building.`],
  ['christmaseve', 'Christmas Eve', 'Everybody be quiet. Somebody large is on the roof.', 'tree', '12-24', `
    I have wrapped your present. | It is a cup. | You do not know that. | It has a handle, Gus.
    Is that snow real? | It is soap. | It tastes like soap. | Gus.
    Who is on the roof? | The man with the ladder. | He has a bag. | Then let him work.
    The tree is a little crooked. | The studio is crooked. The tree is right.`],
  ['christmas', 'Christmas', 'Merry Christmas from the desk. The paper hats are compulsory.', 'tree', '12-25', `
    Merry Christmas. | I got socks. | I gave you those socks. | I love them. They are both left.
    How was the dinner? | It is still going. | You are here. | I left a coat on my chair.
    Everybody is at home today. | We are here. | That is what I said.
    There is one present left under the tree. | Who is it for? | It says "for the viewer". Shake it. Gently.`],
  ['newmoonyear', 'Lunar New Year', 'A new year with a new animal. We had to change the sign.', 'lanterns', d => LUNAR[d.getFullYear()] ? LUNAR[d.getFullYear()] === `${d.getMonth() + 1}-${d.getDate()}` : inCalendar('chinese', d) === '1 1', `
    Happy new year. | Again? | There are several. I go to all of them.
    A red envelope. | What is in it? | A coin. | Lucky. | It was my coin. Now it is luckier.
    There was a dragon in the corridor. | How many legs? | Twenty-two. Nice shoes.
    You must not sweep today. You sweep out the luck. | I have never swept. | You must be very lucky.`],
  ['friday13', 'Friday the thirteenth', 'Nothing will happen today. Sit down while nothing happens.', 'odd', d => d.getDay() === 5 && d.getDate() === 13, `
    Friday the thirteenth. | I do not believe in that. | You are standing on one leg. | It is a habit.
    A black cat walked across the set. | Was it in the script? | It had a contract.
    Do not open that umbrella. | Which umbrella? | Any umbrella. | It is raining on me, Dot.
    There are only twelve chairs today. | There were thirteen. | I took one home. To be safe.`],
];
function hanukkah(d) { for (let k = 0; k < 8; k++) if (/^25 Kislev$/.test(inCalendar('hebrew', at(d.getTime(), -k)))) return k + 1; return 0; }
const LIST = DAYS.map(([id, name, text, decor, when, lines]) => ({ id, name, text, decor, when, lines: lines && pool(lines), eve: typeof when === 'function' ? /hebrew|umalqura|hanukkah/.test(String(when)) : when.startsWith('hebrew') }));
const fits = (x, d) => typeof x.when === 'function' ? x.when(d) : x.when.startsWith('hebrew ') ? x.when.slice(7).split('|').includes(inCalendar('hebrew', d)) : x.when === `${d.getMonth() + 1}-${d.getDate()}`;
/** What day it is for the viewer: { id, key, name, text, decor, n, lines } or null. `solemn`: a day for no jokes and no adverts. */
export function occasion(ms) {
  const today = at(ms), next = at(ms, 1), late = new Date(ms).getHours() >= EVENING;
  for (const x of LIST) {
    const d = x.eve && late ? (fits(x, next) ? next : x.id === 'memorial' && fits(x, today) ? today : null) : fits(x, today) ? today : null; if (!d) continue;
    if (!x.lines) return { id: x.id, solemn: true }; const n = x.id === 'hanukkah' ? hanukkah(d) : 0;
    return { id: x.id, key: `${x.id}|${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, name: x.name, text: x.text.replace('{n}', n), decor: x.decor, n, lines: x.lines };
  }
  return null;
}
export const OCCASIONS = LIST;

export const BIRTHDAY = {
  open: pool(`
    Happy birthday, {name}. | {age} today. I have the tape of every one of them.
    There is a cake on the desk. | It is for {name}. | {name} is not here. | So it is a sad cake. Pass a fork.
    {name} is {age}. | Already? | One day at a time, Gus. We were there.
    Somebody has a birthday. | Is it me? | It is {name}. | It is never me.
    {age} candles. | I lit them. | All of them? | I started this morning.
    We have a hat for this. | One hat. | We share the hat.
    A very happy birthday to {name}. | We sang. They could not hear it. | That was best for everybody.
    {name} turned {age}. | How do they do it? | The same way as everybody. By waiting.
    I remember the day {name} was born. | You were asleep. | I remember it warmly.
    {age} years on air, and never late. | You are late every day. | I am not {name}.`),
  year: pool(`
    What was the best of the year? | We voted. Here it is.
    Let us look at the year behind it. | The good bit. | The good bit.
    It was quite a year. | Roll the tape. Roll it proudly.
    If you remember one thing from that year, make it this.
    I would like to see this one again. | You ask for that every week. | It is good.
    This was the year. | All of it? | Our favourite corner of it.`),
  close: pool(`
    To {name}. | To {name}. Is there more cake?
    Many more, {name}. | We have the tape for it.
    Blow out the candles, Gus. | I wished for a chair. | You cannot tell us that.
    Same time next year. | I will keep the hat.
    That is a year older for {name}. | And for us. | Speak for yourself.
    Back to the birthday. | Save us a slice, {name}.`),
  first: pool(`
    One year old. | A whole year of film, and they slept through most of it.
    One candle. | I can manage one candle.
    {name} is one. | What did they learn? | Everything. We will need it later.`),
  grown: pool(`
    Eighteen. | They can vote now. | For what? | For the soup, in our canteen.
    {name} is grown up. | Says who? | The calendar. Nobody else.
    Eighteen years old. | I still see the small shoes. | You kept the small shoes, Gus. | I kept one.`),
  round: pool(`
    A round one. {age}. | They look good on {name}, the round ones.
    {age}. | That is a number with a chair of its own.
    {age} years. | I need a bigger shelf for the tapes.
    A big birthday. | They are all the same size, Dot. | Not this one.`),
};
/** The lines for one birthday: [opening, the year, the end], each an exchange. */
export function birthdayLines(r, age) {
  const one = l => l[(r() * l.length) | 0], special = age === 1 ? 'first' : age === 18 ? 'grown' : age % 10 === 0 ? 'round' : null;
  return [special ? one(BIRTHDAY[special]) : one(BIRTHDAY.open), one(BIRTHDAY.year), one(BIRTHDAY.close)];
}
