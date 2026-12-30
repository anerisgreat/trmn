// adverts.js — the sponsors. Every product is made up. Shown in the middle of a long recap and of a holiday show (never
// near grief, see `quiet` in broadcast.js), and named in the strip at the bottom when the scene fits. The set is show/advert in render/sets/studio.js.
// To add one: name (letters, digits, spaces, at most 16) | shape | two colours | who shows it | pose | what is said in the strip | small print | the spot, a voice per part.
const rows = `
MORNING LUMPS | box | e0a13a b0453a | child | cheer | Morning Lumps. Breakfast, but in lumps | Lumps may differ in size | Do your mornings have no lumps? | Morning Lumps. Now with a second lump. | I had one. I am still having it.
UNCLE BORIS SOUP | can | b0453a f3e3c0 | chef | talk | Uncle Boris Soup. It is warm | Heat not included | Uncle Boris made one soup in his life. | This is that soup. | We bought all of it.
PROBABLY HAM | can | d98a9a 8a4a55 | shopkeeper | talk | Probably Ham. Ask no more | The maker is fairly sure | Is it ham? | Probably. | Probably Ham. It never said a word.
GLUM TEA | teapot | 5f7fa8 e8dcc0 | elder | drink | Glum Tea. For after the news | Does not cheer you up | Some teas make promises. | Glum Tea sits next to you, and says nothing.
MILDLY FIZZY | bottle | 4fa39a f3d58a | teen | drink | Mildly Fizzy. Do not shake, it makes no difference | Contains a bubble | Too much fizz? | Too little fizz? | Mildly Fizzy. There is a bubble in there.
FISH IN A TUBE | tube | 7f93a6 e0a13a | lifeguard | cheer | Fish in a Tube. At last | Squeeze away from face | Fish has always had one problem. | The shape. | Fish in a Tube. You are welcome.
DOG JAM | jar | 7a3440 f3e3c0 | adult | think | Dog Jam. For dogs, not of dogs | We get many letters about this | It is jam. | For dogs. | It is not made of dogs, Gus.
BIG JELLY | bowl | d64f7c 6fe0d8 | child | cheer | Big Jelly. It moved by itself | Keep the door closed | It is big. | It is jelly. | Do not turn your back on it.
GOOD SPOON | spoon | c9ced3 b0453a | chef | cheer | Good Spoon. You have used a bad one | Fork sold separately | How many spoons do you have? | And how many of them are good? | Good Spoon. One is enough.
PLONK CHAIRS | chair | 2b9f97 b08357 | builder | sit | Plonk. Sit down | Has four legs, as shown | You are standing. | Why are you standing? | Plonk. It has a chair.
DOZE PILLOWS | pillow | f4efe6 9cc9dd | elder | idle | Doze. Your head is heavy | Do not use while driving | It is a pillow. | I tested it for the whole of last week.
WARM ENOUGH | sock | d9a441 7a3440 | hiker | wave | Warm Enough socks. Two in every pair | Pairs come in one colour: brownish | Are your feet warm? | Not warm. Warm enough. | Then you know the name.
THE OTHER SOCK | sock | 3f7fc4 e8dcc0 | adult | think | The Other Sock. We found it | We cannot tell you where | You have one sock. | We have the other one. | Do not ask how. Call us.
LEFT SHOES | shoe | 6f4e37 e2553d | athlete | cheer | Left Shoes. Half price, half the shoes | Right shoes: other shop | All our shoes are left shoes. | It was a mistake at the factory. | It is now a brand.
DRY ISH | umbrella | e2553d f3d58a | postman | umbrella | Dryish. The umbrella for most of you | Shoulders not covered | Rain? | Dryish keeps most of you mostly dry. | That is more than the weather does.
JUST A LAMP | lamp | f3d58a 5b4232 | librarian | talk | Just a Lamp. You can see now | Bulb likes the dark. Do not discuss it | It does not talk. | It does not know your name. | It is Just a Lamp. I love this lamp.
TICK CLOCKS | clock | 3b4256 f3e3c0 | executive | think | Tick. The tock costs extra | Correct twice a day, at least | Tick. | Where is the tock? | The tock is in the expensive one.
NEARLY GOLD | watch | d9a441 33302f | groom | wave | Nearly Gold. From a distance | Keep dry, and far away | It shines like gold. | It costs like tin. | Nearly Gold. Stand further back.
BRICK PHONE | phone | 33302f 8fe08a | office_worker | phone | Brick. A phone you cannot lose | May be used as a brick | Other phones break. | This one breaks the floor. | Brick. Hello? | It is for you.
SLOW MAIL | poster | b0453a f4efe6 | postman | wave | Slow Mail. It will get there | Your letter is having a nice time | Write today. | It arrives when you have forgotten about it. | That is called a surprise.
BEIGE | bucket | d3bd92 8a8278 | builder | paint | Beige. Nobody will say anything | Also in a slightly different beige | Red shouts. | Blue sulks. | Beige. Your wall will thank you. Quietly.
SKY PAINT | bucket | 6fb0dc f4efe6 | builder | paint | Sky Paint. Used by professionals | Do not lean on the sky | What a sky. | Who does your sky? | Sky Paint. Two coats, and let the clouds dry.
STICKY STUFF | roll | 9a9a92 e2553d | mechanic | hammer | Sticky Stuff. It holds this studio together | We mean that | It holds pipes. | It holds bumpers. | It holds the desk. Do not touch the desk.
A LADDER | ladder | b08357 d8452f | builder | wave | A Ladder. For up | Also works for down | You are down there. | The thing is up there. | You see where this is going.
CLEANISH SOAP | soap | 9ed0c0 f4efe6 | nurse | talk | Cleanish Soap. Better than before | Smells of a green room | Are you dirty? | You will be less dirty. | We never promise more than that.
BIG BOX | cube | c49a6a 8a5f38 | delivery_rider | carry | Big Box. What is in it? Your things | Things not included | Do you have things? | Put them in a box. | Now you have one thing.
IT OPENS DOORS | door | 4d7a66 d9a441 | executive | wave | It Opens. Doors that do | It also closes, on request | Your old door: closed. | Our door: it opens. | We tried it many times. It was a good day.
WALL SURE | poster | 4d6d92 f3d58a | executive | talk | Wall Sure. Insurance for things that fall | Falling lamps are not covered. Do not ask | Things fall. | From shelves. From the sky. | Not from the sky, Gus. That was a plane.
STAY HERE TRAVEL | poster | 2b9f97 f3e3c0 | flight_attendant | wave | Stay Here Travel. Why leave? | All flights are full. They always are | Dreaming of far away? | The queues. The mosquitoes. | Stay Here. We have your room ready. It is your room.
RENT A CROWD | poster | 7d5a96 f0c03e | street_performer | cheer | Rent a Crowd. They wave, they walk past | Extras go home at six | An empty street? | A quiet wedding? | Rent a Crowd. They have walked past you before.`;
const hex = s => parseInt(s, 16);
export const ADS = rows.trim().split('\n').map(l => { const [name, shape, colors, who, pose, line, small, ...say] = l.split(' | ').map(s => s.trim()), [a, b] = colors.split(' ').map(hex); return { id: name.toLowerCase().replace(/ /g, '_'), name, title: name.toLowerCase().replace(/(^| )\w/g, c => c.toUpperCase()), shape, a, b, who, pose, line, small, say }; });
export const SHAPES = [...new Set(ADS.map(a => a.shape))];

// Which product goes with what is on now: scene id, place and pose in one string.
const PLACES = [[/breakfast|cereal|porridge|toast/, 'morning_lumps good_spoon'], [/soup|sick_/, 'uncle_boris_soup glum_tea'], [/sit_eat|cook|chop|kitchen/, 'uncle_boris_soup good_spoon probably_ham big_jelly fish_in_a_tube'], [/sit_drink|cafe|\bdrink/, 'glum_tea mildly_fizzy'], [/pet|dog|cat_/, 'dog_jam'],
  [/sleep|nap|bedroom/, 'doze_pillows just_a_lamp'], [/walk|run|hike|gym|exercise/, 'left_shoes warm_enough'], [/rain|umbrella/, 'dry_ish'], [/read|library|desk/, 'just_a_lamp tick_clocks'], [/phone|call/, 'brick_phone'], [/post|letter|sit_write/, 'slow_mail'],
  [/paint|studio|attic/, 'beige sky_paint'], [/hammer|workshop|garage|mechanic|fix|repair/, 'sticky_stuff a_ladder'], [/bath|shower|laundry|clean|brush/, 'cleanish_soap the_other_sock'], [/car|transit|train|airport|drive|commute/, 'stay_here_travel wall_sure tick_clocks'], [/moving|carry|store|market/, 'big_box'], [/hall|door|moving|new_home|key/, 'it_opens_doors'], [/living_room|sofa/, 'plonk_chairs just_a_lamp'], [/office|bank|meeting|work_/, 'nearly_gold tick_clocks wall_sure plonk_chairs'], [/street|square|festival|party|venue/, 'rent_a_crowd stay_here_travel']];
const byId = new Map(ADS.map(a => [a.id, a]));
/** The sponsor of a scene, or null. `n` turns the choice over, so that it is not always the same one. */
export function sponsorOf(entry, n = 0) { const s = `${entry.sceneId} ${entry.location} ${entry.pose}`, hit = PLACES.filter(([re]) => re.test(s)).flatMap(x => x[1].split(' ')); return hit.length ? byId.get(hit[Math.abs(n) % hit.length]) : null; }
export { PLACES };
