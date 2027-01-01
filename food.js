// food.js — what is on the plate. Pure; see docs/CONTRACT.md.
//
// A meal belongs to a day and a sitting, not to a slot: what is cooked at six is eaten at seven and may be in
// tomorrow's lunch box. Offsets: 2100000 taste, cooks · 2101000 repertoires · 2120000+day*4+sitting meals (…2266000)
// 2270000 birthday cakes · 2280000 snacks and orders
import { makeRng, getDay } from './life.js';
import { climateOf, doyOf, seasonOf } from './world.js';

const YEAR = 365.25;
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
function draw(r, list, weight) { let sum = 0; const w = list.map(x => { const k = Math.max(0, weight(x)); sum += k; return k; }); if (!sum) return list[0]; let u = r() * sum; for (let i = 0; i < list.length; i++) if ((u -= w[i]) < 0) return list[i]; return list.at(-1); }

// ─── THE COOKBOOK ─────────────────────────────────────────────────────────────
// name | icon | sittings | vessel shape | colours | cost difficulty | seasons | ingredients
// sittings: b breakfast l lunch d dinner s snack k cake; after a '/': k children like it, m soft enough for a toddler,
//           t takeaway, r restaurant or street only, c on the menu of a café, o fits in a lunch box, g barbecue, h steams
// vessel: p plate b bowl x box m mug d board a pan c cone k cake g glass t basket; seasons: w winter s spring u summer a autumn, - all year
const VESSEL = { p: 'plate', b: 'bowl', x: 'box', m: 'mug', d: 'board', a: 'pan', c: 'cone', k: 'cake', g: 'glass', t: 'basket' };
const SHAPE = { mo: 'mound', fl: 'flat', st: 'stack', sl: 'slices', so: 'soup', wh: 'whole', sk: 'skewer', no: 'noodles', pi: 'pieces' };
const INK = { R: 0xc8563c, C: 0xf2e3c6, B: 0x9c6a42, G: 0xd9a441, E: 0x6f8b57, L: 0x5f9460, W: 0xf7f3ea, D: 0x5b4232, O: 0xe08a3c, P: 0xe5a39a, Y: 0xf3d58a, U: 0x6d4a5e, K: 0x33302f, T: 0xdcb27a, M: 0x8c4a32, H: 0x5b3a2a, V: 0x8a8f4a, F: 0x9c3a4a, I: 0xb6a6cc };
const BOOK = {
  home: `
Tomato soup|🍲|ld/mkhco|bso|RC|01|-|tomato
Chicken noodle soup|🍲|ld/mkh|bno|YOE|01|wa|chicken
Potato and leek soup|🥣|ld/mh|bso|CE|01|wa|onion
Lentil soup|🥣|ld/mho|bso|BOE|01|wa|lentils
Pumpkin soup|🎃|ld/mhc|bso|OC|01|a|pumpkin
Pea soup with sausage|🥣|ld/h|bso|EM|01|w|peas
Pasta with butter|🍝|ld/km|bno|YC|00|-|pasta
Tuna pasta|🍝|ld/ko|bno|CPE|01|-|fish
Macaroni and cheese|🧀|ld/kmh|bno|GO|01|-|cheese
Beans on toast|🥫|bld/k|pfl|TO|00|-|beans
Grilled cheese sandwich|🥪|ld/kc|pst|TG|00|-|cheese
Baked potato with toppings|🥔|ld/kh|pwh|BYE|01|wa|cheese
Mashed potatoes and meatballs|🍽️|d/kmh|pmo|CMD|01|-|meat
Meatloaf with gravy|🍖|d/h|psl|MDC|12|wa|meat
Roast chicken and potatoes|🍗|d/kh|pwh|GTE|12|-|chicken
Chicken thighs on rice|🍗|ld/kho|pmo|WGE|11|-|chicken
Vegetable stew|🍲|d/mho|bso|OEB|01|wa|carrots
Beef stew|🍲|d/h|bso|DOC|12|wa|meat
Fish fingers with peas|🐟|ld/k|ppi|OEC|00|-|fish peas
Sausages and mash|🌭|ld/kh|pmo|CMD|01|wa|meat
Fried egg on rice|🍳|bld/km|bmo|WYO|00|-|egg
Omelette with herbs|🍳|bld/mc|pfl|YE|01|-|egg
Stuffed peppers|🌶️|d/h|pwh|RWE|12|ua|peppers rice
Cauliflower cheese|🧀|d/mh|ppi|CGE|11|wa|cheese cauliflower
Broccoli bake|🥦|d/mh|pmo|EGC|11|wa|broccoli cheese
Corn on the cob|🌽|ls/kg|pwh|GY|00|u|corn
Potato salad with egg|🥔|ld/og|bmo|YEC|01|su|egg onion
Green salad and bread|🥗|l/oc|bmo|LER|00|su|lettuce
Big Sunday roast|🍖|d/h|psl|MCEO|23|wa|meat
Everything-left-in-the-fridge stir fry|🥘|d/ho|amo|EORT|01|-|onion`,
  italian: `
Spaghetti bolognese|🍝|ld/kmho|bno|YRM|11|-|meat tomato
Spaghetti with garlic and oil|🍝|d/|bno|YE|01|-|garlic
Carbonara|🍝|d/h|bno|YPC|12|-|egg
Lasagne|🍝|d/kho|psl|ORC|12|-|meat cheese
Pesto pasta|🍝|ld/kmo|bno|LYE|11|su|basil
Mushroom risotto|🍄|d/mh|bmo|CBE|13|a|mushrooms
Pizza margherita|🍕|ld/kt|dfl|RCE|11|-|tomato cheese
Pizza with olives and anchovies|🍕|d/t|dfl|RKC|11|-|olives fish
Pizza with everything|🍕|d/kt|dfl|RGEM|11|-|cheese mushrooms
Gnocchi with sage butter|🥔|d/mh|bpi|YE|13|a|butter
Minestrone|🍲|ld/mho|bso|REO|01|wa|beans
Caprese salad|🍅|l/oc|psl|RWE|10|u|tomato basil
Aubergine parmigiana|🍆|d/h|psl|URC|12|ua|aubergine cheese
Ravioli with ricotta|🥟|d/kmh|bpi|YCR|22|-|cheese
Panini with ham|🥪|l/cko|dst|TPE|10|-|meat
Vitello tonnato|🍽️|d/r|psl|PCV|32|u|meat fish
Osso buco|🍖|d/rh|pwh|MGO|33|w|meat`,
  french: `
Onion soup with a cheese lid|🧅|ld/h|bso|BGD|02|w|onion cheese
Quiche Lorraine|🥧|ld/co|psl|YPT|12|-|egg meat
Ratatouille|🥘|ld/mho|bmo|RUE|12|u|aubergine tomato
Coq au vin|🍗|d/rh|bpi|UDE|23|wa|chicken wine
Boeuf bourguignon|🍲|d/rh|bso|DUO|23|w|meat wine
Croque monsieur|🥪|l/ckh|pst|TGP|11|-|cheese meat
Niçoise salad|🥗|l/c|bmo|LYUK|11|u|olives fish egg
Mussels in white wine|🐚|d/rh|api|KOC|22|a|seafood wine
Crêpes with lemon|🥞|bs/kc|pfl|YT|02|-|egg
Steak frites|🥩|d/rk|psl|MGE|21|-|meat
Sole with butter|🐟|d/r|pwh|CYE|33|s|fish butter
Cassoulet|🍲|d/h|bmo|OMD|23|w|beans meat
Tarte flambée|🍕|d/|dfl|CPB|11|a|onion cream
Cheese soufflé|🧀|d/h|bmo|GT|23|-|egg cheese
Snails in garlic butter|🐌|d/r|ppi|BEG|32|-|garlic snails`,
  japanese: `
Miso soup with tofu|🍜|bl/hm|bso|TWE|01|-|tofu
Ramen with a soft egg|🍜|ld/rth|bno|YDPE|12|wa|egg meat
Udon in broth|🍜|ld/kmh|bno|WBE|11|-|noodles
Cold soba|🍜|ld/o|tno|BKE|11|u|noodles
Sushi|🍣|ld/rto|dpi|WOPK|23|-|fish rice
Chirashi bowl|🍣|ld/r|bmo|WOGE|22|su|fish rice
Chicken katsu curry|🍛|ld/kht|pmo|WDG|12|-|chicken
Teriyaki salmon|🐟|d/ho|pfl|OWE|22|-|fish
Okonomiyaki|🥞|d/kh|afl|TDPE|12|-|cabbage egg
Onigiri|🍙|bls/ko|ppi|WK|01|-|rice
Tempura|🍤|d/r|tpi|YGO|23|-|seafood
Gyoza|🥟|ld/kto|apl|TGE|12|-|cabbage meat
Tamago sandwich|🥪|ls/oc|pst|WY|01|-|egg
Oyakodon|🍚|ld/h|bmo|YWE|11|-|egg chicken`,
  chinese: `
Egg fried rice|🍚|ld/ktoh|bmo|YWE|01|-|egg rice
Sweet and sour chicken|🍗|d/kth|bpi|ORG|12|-|chicken peppers
Kung pao chicken|🌶️|d/th|bpi|MRG|12|-|chicken nuts
Mapo tofu|🌶️|d/th|bso|RCE|12|-|tofu
Dumplings, steamed|🥟|ld/kmth|tpi|CWE|12|-|meat
Chow mein|🥡|ld/kto|xno|GBE|11|-|noodles
Wonton soup|🥣|ld/mh|bso|YCE|12|wa|meat
Peking duck with pancakes|🦆|d/r|dsl|MTE|33|-|meat
Steamed fish with ginger|🐟|d/hr|pwh|WEK|22|-|fish ginger
Congee|🥣|bl/mh|bso|WE|01|w|rice
Dan dan noodles|🍜|ld/th|bno|TRE|12|-|noodles nuts
Tomato and egg|🍅|ld/kmh|bmo|RY|01|-|egg tomato
Hot pot|🍲|d/rh|apl|REPW|22|w|meat`,
  indian: `
Dal with rice|🍛|ld/mho|bmo|GWE|01|-|lentils
Butter chicken|🍛|d/kth|bso|OCE|12|-|chicken
Chana masala|🍛|ld/tho|bso|BOE|11|-|chickpeas
Palak paneer|🍛|d/th|bso|EWC|12|-|spinach cheese
Vegetable biryani|🍚|ld/tho|bmo|GOE|13|-|rice
Lamb rogan josh|🍛|d/rth|bso|MRE|23|wa|meat
Masala dosa|🥞|bl/r|pfl|TGE|13|-|potato lentils
Samosas|🥟|s/kto|ppi|TGE|12|-|peas potato
Tandoori chicken|🍗|d/rg|ppi|ROE|12|-|chicken
Aloo gobi|🥔|d/hto|bmo|GCE|11|-|cauliflower potato
Egg curry|🍛|d/h|bso|OYE|11|-|egg
Naan with everything|🥙|d/t|dfl|TGE|11|-|garlic`,
  mexican: `
Tacos al pastor|🌮|ld/tr|dpi|YOE|11|-|meat coriander
Fish tacos|🌮|ld/t|dpi|YCE|12|u|fish coriander
Taco night, assemble yourself|🌮|d/k|dpi|YMLR|11|-|meat
Bean burrito|🌯|ld/ktoh|pwh|TBE|01|-|beans
Chicken enchiladas|🌯|d/h|ppl|ORC|12|-|chicken cheese
Quesadilla|🧀|lds/kt|pfl|TG|00|-|cheese
Chilli con carne|🌶️|d/hto|bso|MRE|11|wa|beans meat
Guacamole and chips|🥑|s/kc|bmo|EVY|10|u|avocado
Huevos rancheros|🍳|b/ch|afl|RYE|11|-|egg beans
Pozole|🍲|d/h|bso|RCE|12|w|corn meat
Tortilla soup|🍲|ld/h|bso|RYE|11|wa|corn
Ceviche|🍋|ld/r|gpi|PEO|22|u|fish coriander`,
  middle_eastern: `
Hummus with warm bread|🥙|bls/koc|bso|CTV|01|-|chickpeas
Falafel in pita|🧆|ls/ktoc|ppi|BTL|01|-|chickpeas
Shakshuka|🍳|bld/hc|aso|RYE|01|-|egg tomato
Shawarma|🥙|ld/tk|pwh|TME|11|-|meat
Tabbouleh|🥗|l/o|bmo|LRC|01|su|parsley
Mujaddara|🍚|ld/mho|bmo|BDT|01|-|lentils onion
Lamb kofta|🍢|d/gh|psk|MEW|12|-|meat
Stuffed vine leaves|🍃|ls/o|ppi|VE|12|-|rice
Maqluba|🍚|d/h|pmo|GUO|23|-|aubergine rice
Fattoush|🥗|l/oc|bmo|LRT|01|u|lettuce
Baba ganoush|🍆|s/|bso|TVR|01|-|aubergine
Chicken with sumac and onions|🍗|d/h|pmo|TUG|12|-|chicken onion
Sabich|🥙|bl/tc|pwh|TUY|11|-|aubergine egg
Lahmacun|🥙|ld/t|dfl|MRE|12|-|meat`,
  greek: `
Greek salad|🥗|ld/oc|bmo|RWLK|11|u|olives cheese
Moussaka|🍆|d/h|psl|MUC|23|a|aubergine meat
Souvlaki|🍢|ld/tkg|psk|BWE|11|-|meat
Spanakopita|🥧|ls/oc|psl|TEW|12|-|spinach cheese
Avgolemono|🍋|ld/mh|bso|YWE|12|w|egg chicken
Grilled octopus|🐙|d/rg|ppi|UYE|32|u|seafood
Giant beans in tomato|🥣|ld/mo|bso|RCE|01|-|beans
Pastitsio|🍝|d/kh|psl|YMC|12|-|meat pasta
Fried courgettes with yoghurt|🥒|s/|ppi|YEW|01|u|courgette`,
  spanish: `
Paella|🥘|ld/rh|amo|GOPE|23|-|seafood rice
Tortilla española|🍳|bld/kmoc|psl|YTC|11|-|egg potato
Gazpacho|🍅|ld/oc|bso|RE|01|u|tomato
Patatas bravas|🥔|s/rk|ppi|GR|01|-|potato
Prawns in garlic|🍤|d/rh|api|PRE|21|-|seafood garlic
Croquetas|🧆|s/kr|ppi|GT|12|-|meat
Tapas, eleven small plates|🍢|d/r|dpi|RVGP|22|-|olives
Lentils with chorizo|🍲|ld/h|bso|BRO|01|wa|lentils meat
Fideuà|🥘|d/rh|ano|OPE|22|-|seafood
Octopus with paprika|🐙|d/r|dpi|PRV|32|-|seafood`,
  thai: `
Pad thai|🍜|ld/kt|pno|OEP|12|-|noodles nuts
Green curry|🍛|d/th|bso|EWC|12|-|coconut
Tom yum|🍲|ld/rth|bso|ORE|12|-|seafood coriander
Papaya salad|🥗|l/r|bmo|YORE|11|u|nuts
Massaman curry|🍛|d/rth|bso|BGC|13|wa|coconut nuts
Basil chicken with a fried egg|🍳|ld/th|pmo|WBEY|11|-|chicken basil
Mango sticky rice|🥭|sk/r|psl|GW|11|u|coconut rice
Pineapple fried rice|🍍|ld/kt|bmo|GYE|11|-|rice
Coconut soup|🥥|ld/h|bso|WOE|12|-|coconut
Satay skewers|🍢|ds/ktg|psk|GBE|12|-|nuts chicken`,
  vietnamese: `
Pho|🍜|bld/rth|bno|WBEP|13|-|noodles coriander
Banh mi|🥖|l/tco|pwh|TOE|11|-|coriander meat
Summer rolls|🌯|ls/to|ppi|WEP|12|u|seafood
Bun cha|🍜|ld/r|bno|WME|12|u|meat noodles
Lemongrass chicken|🍗|d/ho|pmo|GWE|11|-|chicken
Caramel fish|🐟|d/h|bpi|DWE|12|-|fish
Crispy pancake|🥞|d/r|pfl|YEP|13|-|seafood`,
  korean: `
Bibimbap|🍚|ld/th|bmo|WOEY|12|-|egg rice
Kimchi stew|🍲|ld/h|bso|RCE|11|w|cabbage
Korean fried chicken|🍗|d/kt|tpi|RO|12|-|chicken
Bulgogi|🥩|d/hg|amo|MEW|22|-|meat
Japchae|🍜|ld/o|bno|BOE|12|-|noodles
Kimbap|🍙|ls/ko|psl|KWOE|12|-|rice
Tteokbokki|🌶️|s/tr|bpi|RC|11|-|rice
Seafood pancake|🥞|ds/t|pfl|YEP|12|-|seafood`,
  nordic: `
Swedish meatballs|🍽️|ld/kh|pmo|CMF|12|-|meat
Gravlax on rye|🐟|bls/c|dfl|OD|22|-|fish
Pickled herring and potatoes|🐟|ld/|ppi|IYE|11|su|fish onion
Salmon soup|🍲|ld/mh|bso|COE|12|wa|fish cream
Karelian pasties|🥧|bs/o|ppi|DC|12|-|rice egg
Pyttipanna|🥔|bld/k|amo|GMF|01|-|beetroot egg
Open prawn sandwich|🍤|l/c|pst|TPE|21|su|seafood
Jansson’s temptation|🥔|d/h|pmo|CGB|12|w|fish cream
Reindeer stew|🍲|d/h|bso|DCF|32|w|meat
Smoked fish and crispbread|🐟|ls/|dpi|GT|11|-|fish
Yellow pea soup, as on Thursdays|🥣|ld/h|bso|GP|01|wa|peas`,
  german: `
Wiener schnitzel|🍽️|ld/krh|pfl|GYE|12|-|meat
Bratwurst with mustard|🌭|ld/ktg|ppi|BGT|01|-|meat
Sauerkraut and dumplings|🥟|d/h|pmo|YCM|12|w|cabbage
Käsespätzle|🧀|d/kh|bno|YGB|12|wa|cheese onion
Goulash|🍲|d/h|bso|MRC|12|wa|meat
Potato pancakes with apple sauce|🥞|lds/k|pfl|GY|02|a|potato
White asparagus with ham|🍽️|d/r|pfl|CPY|21|s|asparagus meat
Pierogi|🥟|ld/kmh|ppi|CGB|12|-|potato cheese
Borscht|🍲|ld/ho|bso|FWE|01|w|beetroot
Stuffed cabbage|🥬|d/h|pwh|VRE|12|wa|cabbage meat
Pretzel with butter|🥨|s/koc|pwh|DY|02|-|butter`,
  british: `
Fish and chips|🐟|ld/kt|tpi|GYE|11|-|fish peas
Shepherd’s pie|🥧|d/kmh|pmo|GMO|12|wa|meat peas
Steak and ale pie|🥧|d/rh|pwh|TDE|22|wa|meat
Toad in the hole|🌭|d/kh|amo|GMT|12|w|meat egg
Bangers with onion gravy|🌭|d/h|pmo|CMD|01|-|meat onion
Cottage cheese jacket potato|🥔|l/mo|pwh|BWE|00|-|cheese
Cornish pasty|🥟|ls/to|pwh|TG|12|-|meat
Bubble and squeak|🥬|bl/|amo|VGC|01|w|cabbage
Chicken tikka masala|🍛|d/kth|bso|OWE|12|-|chicken
Ploughman’s lunch|🧀|l/c|dpi|GTRE|11|su|cheese onion
Liver and onions|🍽️|d/h|pfl|DBC|01|-|liver onion
Cullen skink|🍲|ld/h|bso|CGE|12|w|fish`,
  american: `
Cheeseburger|🍔|ld/ktrg|pst|TMGL|11|-|meat cheese
Pancakes with syrup|🥞|b/kc|pst|TYD|01|-|egg
Hot dog|🌭|ls/ktg|pwh|TRG|00|-|meat
Barbecue ribs|🍖|d/rg|dwh|MDG|22|u|meat
Buffalo wings|🍗|ds/tr|tpi|OGE|11|-|chicken
Clam chowder|🥣|ld/rh|bso|CGE|12|w|seafood
Cobb salad|🥗|l/co|bmo|LYPO|11|-|egg meat
Jambalaya|🥘|d/h|amo|OREW|12|-|seafood rice
Pulled pork sandwich|🥪|ld/tg|pst|TMO|12|-|meat
Sloppy joe|🍔|ld/k|pst|TRM|01|-|meat
Fried chicken|🍗|d/kt|tpi|GT|12|-|chicken
Club sandwich|🥪|l/cr|pst|TLPY|11|-|chicken
Philly cheesesteak|🥖|ld/t|pwh|TMY|11|-|meat cheese
Tuna melt|🥪|l/c|pst|TPG|01|-|fish cheese`,
  african: `
Tagine with apricots|🍲|d/h|bpi|OBE|13|-|meat
Couscous with seven vegetables|🍲|ld/mh|bmo|YOE|12|-|carrots
Injera with stews|🥙|d/r|dfl|TREG|13|-|lentils
Jollof rice|🍚|ld/hko|bmo|ORE|12|-|rice tomato
Groundnut stew|🍲|d/h|bso|BOC|12|-|nuts
Bobotie|🥧|d/h|psl|GME|12|-|meat egg
Harira|🥣|ld/mh|bso|ORE|01|w|lentils
Bunny chow|🍞|ld/t|dwh|TOR|11|-|beans
Peri-peri chicken|🍗|d/tg|ppi|ORE|11|-|chicken
Koshari|🍚|ld/t|bmo|BRY|01|-|lentils onion`,
  brazilian: `
Feijoada|🍲|ld/rh|bso|KWE|23|-|beans meat
Cheese bread|🧀|bs/kc|tpi|YG|12|-|cheese
Moqueca|🍲|d/h|bso|OCE|22|-|fish coconut
Rice and black beans|🍚|ld/mo|pmo|WKE|00|-|beans
Empanadas|🥟|ls/kto|ppi|TG|12|-|meat
Arepas with cheese|🥙|bs/k|ppi|YCG|11|-|corn cheese
Lomo saltado|🥩|d/rh|pmo|MGRW|21|-|meat
Picanha|🥩|d/rg|dsl|MGE|31|-|meat`,
  breakfast: `
Porridge with honey|🥣|b/mkh|bso|TG|00|wa|oats
Buttered toast|🍞|b/kmc|pfl|TY|00|-|butter
Toast with jam|🍞|b/kmc|pfl|TF|00|-|jam
Boiled egg and soldiers|🥚|b/km|ppi|WYT|00|-|egg
Scrambled eggs|🍳|b/kmch|pmo|YT|00|-|egg
Fried eggs and bacon|🥓|b/kch|afl|WYM|10|-|egg meat
Full breakfast, no regrets|🍳|b/ch|pmo|YMRB|11|-|egg meat beans mushrooms
Cornflakes|🥣|b/km|bpi|GW|00|-|milk
Cereal with too many colours|🥣|b/k|bpi|PGIW|00|-|milk
Muesli with yoghurt|🥣|b/o|bmo|CTF|00|-|nuts oats
Yoghurt with berries|🍓|b/kmc|bso|WFI|10|su|milk
Croissant|🥐|b/kc|pwh|GT|10|-|butter
Avocado toast|🥑|b/c|pfl|TEV|10|-|avocado
French toast|🍞|b/kc|pst|GTY|01|-|egg
Waffles with cream|🧇|b/kc|pst|GWF|11|-|egg
Blueberry pancakes|🥞|b/kc|pst|TUY|11|u|egg
Bagel with cream cheese|🥯|b/coc|pst|TWT|10|-|cheese
Fruit salad|🍓|b/kmoc|bpi|RGLP|10|su|fruit
Half a banana, standing up|🍌|b/m|ppi|YT|00|-|fruit
Cold pizza|🍕|b/|xfl|RCT|00|-|cheese
Cheese and cucumber on rye|🧀|b/o|dfl|DGE|00|-|cheese
Cinnamon roll|🥐|b/kc|pwh|TBW|11|wa|cinnamon
Bircher muesli|🥣|b/o|bso|CEF|01|-|oats fruit
Leftover soup, for some reason|🍲|b/h|bso|OE|00|w|onion`,
  snack: `
Apple, sliced|🍎|s/kmo|ppi|RC|00|-|fruit
Cheese and crackers|🧀|s/ko|dpi|GT|00|-|cheese
Biscuits|🍪|s/kmc|ppi|TB|00|-|butter
Popcorn|🍿|s/k|xmo|YW|00|-|corn
Pretzels from the bag|🥨|s/o|bpi|BT|00|-|salt
Crisps|🥔|s/k|bpi|YG|00|-|potato
Olives|🥗|s/|bpi|VE|10|-|olives
Peanut butter sandwich|🥪|sl/ko|pst|TB|00|-|nuts
Ham sandwich|🥪|ls/koc|pst|TPL|00|-|meat
Egg sandwich|🥪|ls/oc|pst|TYE|00|-|egg
Cheese sandwich|🥪|ls/kmoc|pst|TGL|00|-|cheese
Trail mix|🥜|s/o|bpi|BTF|00|-|nuts raisins
Watermelon|🍉|s/kmg|psl|REL|00|u|fruit
Strawberries|🍓|s/km|bpi|RL|10|su|fruit
Roast chestnuts|🌰|s/h|cpi|DT|00|wa|nuts
Dark chocolate, two squares|🍫|s/|ppi|H|10|-|chocolate
Instant noodles|🍜|lds/kh|bno|YO|00|-|noodles
Carrot sticks with dip|🥕|s/kmo|ppi|OW|00|-|carrots`,
  cake: `
Chocolate cake|🍫|k/kcm|ksl|HD|11|-|chocolate
Apple pie|🥧|k/kch|ksl|TGY|12|a|fruit
Carrot cake|🥕|k/c|ksl|BWO|11|-|carrots nuts
Lemon tart|🍋|k/c|ksl|YTW|12|su|egg
Cheesecake|🍰|k/kc|ksl|YTF|12|-|cheese
Banana bread|🍌|ks/kcmo|dsl|BT|01|-|fruit
Black Forest cake|🍒|k/c|kst|HWF|23|-|chocolate fruit
Brownies|🍫|ks/kco|ppi|HD|01|-|chocolate
Scones with jam|🥐|ks/kc|ppi|TFW|11|-|jam
Strawberry shortcake|🍓|k/kc|kst|WRY|12|su|fruit cream
Tiramisu|☕|k/c|psl|CHD|12|-|coffee
Baklava|🍯|ks/c|ppi|GTE|13|-|nuts
Rhubarb crumble|🥧|k/h|bmo|TPG|01|s|fruit
Ice cream, two scoops|🍨|ks/k|bpi|PCH|00|u|milk
Ice cream cone|🍦|ks/k|cst|PC|10|u|milk
Doughnut|🍩|ks/kc|pwh|TP|10|-|sugar
Muffin|🧁|ks/kco|pwh|TU|01|-|egg
Plum cake|🍰|k/c|ksl|TU|11|a|fruit
Gingerbread|🍪|ks/ko|ppi|BW|01|w|ginger
Rice pudding|🍚|k/kmh|bso|CB|01|w|rice milk
Crème brûlée|🍮|k/r|bso|GY|23|-|egg cream
Fruit jelly|🍮|k/km|bmo|RO|00|-|fruit
Sourdough loaf|🍞|ks/|dwh|TB|02|-|bread
Poppy seed roll|🥐|ks/c|dsl|TK|13|w|seeds`,
};
const fixPl = s => s === 'pl' ? 'pi' : s;
export const DISHES = Object.entries(BOOK).flatMap(([cuisine, text]) => text.trim().split('\n').map(row => {
  const [name, icon, sit, look, colors, cd, season, tags] = row.split('|'), [when, flags = ''] = sit.split('/');
  return { id: slug(name), name, icon, cuisine, when, flags, vessel: VESSEL[look[0]], shape: SHAPE[fixPl(look.slice(1))], colors: [...colors].map(c => INK[c]), cost: +cd[0], hard: +cd[1], season, tags: tags.split(' ') };
}));
const BY_SITTING = Object.fromEntries([...'bldsk'].map(k => [k, DISHES.filter(d => d.when.includes(k))]));
DISHES.forEach((d, i) => { d.turn = Math.imul(i + 1, 2654435761) >>> 8; });
const DISH = new Map(DISHES.map(d => [d.id, d]));
export const CUISINES = Object.keys(BOOK).filter(k => !['breakfast', 'snack', 'cake'].includes(k));
/** Served only in one kind of place; not part of the cookbook. name|icon|look|colours */
const only = (text, extra = {}) => text.trim().split('\n').map(row => { const [name, icon, look, colors, f = ''] = row.split('|'); return { id: slug(name), name, icon, cuisine: 'home', when: '', flags: f, vessel: VESSEL[look[0]], shape: SHAPE[look.slice(1)], colors: [...colors].map(c => INK[c]), cost: 0, hard: 0, season: '-', tags: [], ...extra }; });
const SCHOOL = only(`
Fish shapes and mash|🐟|pmo|OCE
Spaghetti, school style|🍝|pno|YRM|h
Tuesday’s mystery casserole|🥘|pmo|BOE|h
Rice with one meatball|🍚|pmo|WMD
Pizza rectangle|🍕|pfl|RGT
Peas, loose|🥬|pmo|EC
Soup of the day, any day|🥣|bso|OE|h
Jacket potato with beans|🥔|pwh|BO|h
Chicken nuggets, six|🍗|ppi|GR
Pasta bake, corner piece|🧀|psl|GRT|h
Vegetable curry, polite|🍛|pmo|WGE|h
Sausage and gravy|🌭|pmo|CMD|h
Sponge with pink custard|🍰|bso|YP
Macaroni, institutional|🧀|bno|GY|h`);
const HOSPITAL = only(`
Lime jelly|🍮|bmo|L
Orange jelly, wobbling|🍮|bmo|O
Clear broth|🥣|bso|T|h
Beige puree with green puree|🥣|pmo|TE
One slice of toast, no butter|🍞|pfl|T
Lukewarm porridge|🥣|bso|T
Chicken without properties|🍗|pfl|CWE
Custard with a skin|🍮|bso|Y
Mashed potato, one scoop|🥔|pmo|CE
Red jelly, the good kind|🍮|bmo|R`);
const CARE = only(`
Porridge with prunes|🥣|bso|TU|h
Soft-boiled egg, wrapped in a napkin|🥚|bwh|WY
White bread, crusts off|🍞|pfl|WY
Shepherd’s pie, soft|🥧|pmo|GMO|h
Vegetable soup and half a roll|🥣|bso|OET|h
Fish in white sauce|🐟|pfl|WCE
Stewed plums and custard|🍮|bso|YU
Minced something with mash|🍽️|pmo|CMD|h
Semolina with cinnamon|🥣|bso|CB|h
Ham, cut small|🍽️|ppi|PCE`);
const SICKBED = only(`
Chicken soup, the medicinal kind|🍲|bno|YOE|h
Dry toast|🍞|pfl|T
Broth in the big mug|🥣|mso|G|h
Rice, plain, slowly|🍚|bmo|W|h
Mashed banana|🍌|bso|Y
Crackers in bed|🍘|ppi|TC
Ginger and lemon soup|🍋|bso|YO|h`);
const CAMP = only(`
Beans from the tin|🥫|aso|OR|h
Sausage on a stick|🌭|psk|MT|h
Slightly sandy eggs|🍳|afl|YWT|h
Marshmallows, on fire|🍡|psk|WD
Campfire stew|🍲|aso|DOE|h
Flatbread from a hot stone|🥙|dfl|TB
Porridge with ash|🥣|bso|TK|h
Trout, caught or bought|🐟|awh|TGE|h
Potato in foil|🥔|pwh|BY|h
Cold beans, matches wet|🥫|bso|O`);
const BABY = only(`
Warm milk|🍼|gso|W
Bottle, three quarters|🍼|gso|W
Milk, second helping|🍼|gso|C`);
const PUREE = only(`
Carrot puree|🥕|bso|O
Pear puree|🍐|bso|Y
Pea puree|🥣|bso|E
Mashed sweet potato|🍠|bso|O
Apple sauce|🍎|bso|Y
Rice porridge|🥣|bso|W
Yoghurt, mostly worn|🥛|bso|W`);
const KIDCAKE = only(`
Dinosaur cake|🦕|kwh|LEY
Rocket cake|🚀|kst|WRG
Princess cake|👑|kmo|PWG
Hedgehog cake|🦔|kmo|HD
Train cake|🚂|kpi|RGE
Football cake|⚽|kmo|LW
Rainbow cake|🌈|kst|RGLI
Spaceship cake with sprinkles|🛸|kst|IWP`, { cuisine: 'cake' });
const FAIR = only(`
Candyfloss|🍭|cmo|P
Toffee apple|🍎|psk|RT
Hot chestnuts in a paper cone|🌰|cpi|DB|h
Corn dog|🌭|psk|TG
Fries in a cone|🍟|cpi|GY
Fried dough with sugar|🍩|pfl|TW|h
Slush, blue|🥤|gso|I
Ice cream cone, leaning|🍦|cst|CP`);
const CINEMA = only(`
Popcorn, salted|🍿|xmo|YW
Popcorn, sweet|🍿|xmo|YT
Popcorn, the bucket|🍿|xmo|YWG
Nachos with orange cheese|🌽|xpi|GO
Chocolate raisins|🍫|xpi|H
Wine gums, rustling|🍬|xpi|RGLO
Ice cream in a tub|🍨|bmo|CP
Smuggled-in sandwich|🥪|xst|TLP`);
const PARTY = only(`
Finger food, unidentified|🧆|dpi|GTE
Tiny quiches|🥧|ppi|YTP
Cheese cubes on sticks|🧀|dsk|GE
Punch and salted nuts|🥜|bpi|TB
Vol-au-vents|🥐|ppi|TCE
Cold cuts, fanned out|🍖|dsl|PMC`);
const FEAST = {
  new_year: only(`
Lentils for luck|🥣|bso|BOE|h
Hangover eggs|🍳|afl|YWR|h
Dumplings for the new year|🥟|tpi|CWE|h
Leftover party snacks on toast|🍞|pfl|TGP`),
  valentine: only(`
Heart-shaped ravioli|💝|bpi|RCE|h
Oysters, six, bravely|🦪|ppi|ITY
Steak for two|🥩|dsl|MGE|h
Chocolate fondant with two spoons|🍫|pwh|HW|h`),
  spring_festival: only(`
Roast lamb with rosemary|🍖|dwh|MEG|h
Painted eggs and radishes|🥚|bpi|RYIL
Asparagus with new potatoes|🥔|pfl|EYW|h
Braided bread|🍞|dwh|GT`),
  midsummer: only(`
Herring, new potatoes and dill|🐟|ppi|IYE
Grilled salmon outdoors|🐟|dwh|OEY|h
Strawberry cake, first of the year|🍓|kst|WRY`),
  halloween: only(`
Pumpkin soup in the pumpkin|🎃|bso|OE|h
Ghost-shaped mash|👻|pmo|WK|h
Spaghetti with eyeballs|👀|bno|RWK|h`),
  harvest: only(`
Roast turkey with everything|🦃|dwh|BGFE|h
Stuffed squash|🎃|pwh|OBE|h
Chestnut and mushroom pie|🥧|psl|TBE|h
Honey-glazed ham|🍖|dwh|PGB|h`),
  tree: only(`
Mulled wine and gingerbread|🍪|ppi|BW
Candied almonds while decorating|🌰|cpi|BD
Stew eaten next to a tree in a net|🍲|bso|DOE|h`),
  midwinter: only(`
Roast goose with red cabbage|🦆|dwh|BUG|h
Glazed ham with cloves|🍖|dwh|PGB|h
Nut roast, defended by its cook|🥜|dsl|BDE|h
Carp with potato salad|🐟|pfl|TYE|h
Tamales, forty of them|🌽|tpi|YTE|h
Seafood on ice|🦞|dpi|OPW`),
  new_years_eve: only(`
Cheese fondue|🧀|aso|GY|h
Raclette, everyone cooks alone|🧀|api|GYP|h
Tiny things on toast|🍞|dfl|TOK
Sushi platter for midnight|🍣|dpi|WOPK`),
};
const HOLIDAYS = { 0: 'new_year', 44: 'valentine', 100: 'spring_festival', 184: 'midsummer', 303: 'halloween', 330: 'harvest', 350: 'tree', 358: 'midwinter', 364: 'new_years_eve' };
export const SPECIALS = [SCHOOL, HOSPITAL, CARE, SICKBED, CAMP, BABY, PUREE, KIDCAKE, FAIR, CINEMA, PARTY, ...Object.values(FEAST)].flat();

// ─── DRINKS ───────────────────────────────────────────────────────────────────
// name: [icon, vessel, colour, steams]
const DRINK = {
  tea: ['🍵', 'mug', 0xa8653a, 1], 'green tea': ['🍵', 'mug', 0x9fae62, 1], 'mint tea': ['🍵', 'glass', 0xb0a24e, 1], coffee: ['☕', 'mug', 0x3a2720, 1], espresso: ['☕', 'mug', 0x2f1f1a, 1], 'coffee with milk': ['☕', 'mug', 0xb08357, 1], cappuccino: ['☕', 'mug', 0xf2e3c6, 1], 'iced coffee': ['🥤', 'glass', 0x8c6242, 0],
  'hot chocolate': ['☕', 'mug', 0x5b3a2a, 1], water: ['🥛', 'glass', 0xc9e4ea, 0], milk: ['🥛', 'glass', 0xf7f3ea, 0], 'apple juice': ['🥤', 'glass', 0xe3b54a, 0], 'orange juice': ['🍊', 'glass', 0xe99a35, 0], lemonade: ['🍋', 'glass', 0xf3e08a, 0], cola: ['🥤', 'glass', 0x3a2420, 0], 'elderflower cordial': ['🥤', 'glass', 0xeef0c8, 0],
  'red wine': ['🍷', 'glass', 0x7a2440, 0], 'white wine': ['🍷', 'glass', 0xe9dc96, 0], beer: ['🍺', 'glass', 0xd9a441, 0], cider: ['🍺', 'glass', 0xdcae4c, 0], whisky: ['🥃', 'glass', 0xb5702c, 0], cocktail: ['🍹', 'glass', 0xe07a5f, 0], champagne: ['🥂', 'glass', 0xf1df9c, 0], 'gin and tonic': ['🍸', 'glass', 0xdfeeea, 0], 'alcohol-free beer': ['🍺', 'glass', 0xdcb457, 0], sake: ['🍶', 'mug', 0xf2ead8, 1],
  smoothie: ['🥤', 'glass', 0xd9778c, 0], 'mulled wine': ['🍷', 'mug', 0x7a2440, 1], 'iced tea': ['🥤', 'glass', 0xc98a3c, 0], 'coconut water': ['🥥', 'glass', 0xf2f0e2, 0],
};
export const DRINKS = Object.keys(DRINK);
const cap = s => s[0].toUpperCase() + s.slice(1);
const steams = name => !!DRINK[name]?.[3];
function sip(name, quality = 0.6) { quality = Math.round(quality * 100) / 100; const [icon, vessel, color, hot] = DRINK[name]; return { id: slug(name), name: cap(name), icon, cuisine: 'drink', meal: 'drink', look: { vessel, shape: 'soup', colors: [color], steam: !!hot }, drink: null, quality }; }
/** Colour and vessel of the drink next to a meal: { vessel, color, steam } or null. */
export function drinkLook(meal) { const d = meal?.drink && DRINK[meal.drink]; return d ? { vessel: d[1], color: d[2], steam: !!d[3] } : meal?.meal === 'drink' && meal.look ? { vessel: meal.look.vessel, color: meal.look.colors[0], steam: meal.look.steam } : null; }

// ─── TASTE ────────────────────────────────────────────────────────────────────
const ROOTS = { temperate: { home: 4, british: 2, french: 2, german: 2, italian: 2, american: 2 }, maritime: { british: 4, home: 3, nordic: 1.5, french: 2, american: 1, indian: 1.5 }, mediterranean: { italian: 4, greek: 3, spanish: 3, middle_eastern: 2.5, french: 1.5, african: 1 }, continental: { german: 4, home: 3, american: 1.5, italian: 1, chinese: 1.5, korean: 1 },
  nordic: { nordic: 6, home: 2, german: 1, british: 1 }, desert: { middle_eastern: 5, mexican: 2.5, african: 3, indian: 1.5, american: 1 }, tropical: { thai: 3, vietnamese: 2.5, brazilian: 3, indian: 2.5, mexican: 1.5, african: 1.5 } };
const HATES = ['olives', 'mushrooms', 'coriander', 'onion', 'fish', 'beetroot', 'broccoli', 'aubergine', 'coconut', 'liver', 'peas', 'cabbage', 'egg', 'raisins', 'cauliflower', 'nuts', 'seafood', 'spinach', 'courgette', 'beans', 'tofu', 'avocado'];
const taste = new Map();
function tasteFull(seed) {
  let t = taste.get(seed); if (t) return t;
  const r = makeRng(seed, 2100000), roots = ROOTS[climateOf(seed).id], main = draw(r, CUISINES, c => (roots[c] ?? 0) + 0.18), second = draw(r, CUISINES, c => c === main ? 0 : (roots[c] ?? 0) + 0.8), third = draw(r, CUISINES, c => c === main || c === second ? 0 : 1);
  const hates = pick(r, HATES), liked = DISHES.filter(d => !d.tags.includes(hates));
  const love = c => c === main ? 9 : c === second ? 3 : c === 'home' ? 1.3 : 0.5;
  const favourite = draw(r, liked.filter(d => d.when.includes('d') && !d.flags.includes('r') && d.cost < 3 && d.season === '-'), d => love(d.cuisine) * (d.flags.includes('k') ? 1.6 : 1));
  const comfort = new Set([favourite.id]); while (comfort.size < 7) comfort.add(draw(r, liked.filter(d => /[ld]/.test(d.when) && !d.flags.includes('r')), d => love(d.cuisine)).id);
  const breakfast = draw(r, liked.filter(d => d.when.includes('b')), d => (d.cuisine === 'breakfast' ? 2.5 : love(d.cuisine) * 0.5) * (d.cost ? 0.6 : 1) * (d.hard ? 0.4 : 1) * (d.season === '-' ? 1 : 0.2));
  const hot = draw(r, ['coffee', 'coffee with milk', 'tea', 'green tea', 'espresso', 'mint tea', 'cappuccino'], d => ({ coffee: 3, 'coffee with milk': 3, tea: 3, espresso: main === 'italian' || main === 'spanish' ? 3 : 0.7, 'green tea': /japanese|chinese|korean|vietnamese|thai/.test(main) ? 5 : 0.6, 'mint tea': /middle|african/.test(main) ? 5 : 0.3, cappuccino: 1.2 })[d]);
  const evening = draw(r, ['red wine', 'white wine', 'beer', 'water', 'cider', 'iced tea', 'lemonade', 'cola'], d => ({ 'red wine': 3, 'white wine': 2, beer: 3, water: 3 })[d] ?? 0.8), bar = draw(r, ['beer', 'cocktail', 'whisky', 'gin and tonic', 'red wine', 'cider', 'cola'], d => ({ beer: 3, cola: 0.6 })[d] ?? 1.2);
  const cakes = liked.filter(d => d.cuisine === 'cake' && d.vessel === 'cake'), birthday = pick(r, cakes);
  t = { main, second, third, hates, favourite, comfort, breakfast, hot, evening, bar, birthday, love, shift: hash('turn' + seed) >>> 8, ritual: draw(r, liked.filter(d => /[td]/.test(d.flags) && d.when.includes('d') && !d.flags.includes('r')), d => love(d.cuisine)), ritualDay: Math.floor(r() * 6), parentCook: 25 + r() * 60, spouseCook: 20 + r() * 65,
    out: Object.freeze({ cuisine: main, favourite: favourite.id, favouriteName: favourite.name, hates, drink: hot }) };
  if (taste.size > 400) taste.clear();
  taste.set(seed, t); return t;
}
/** For life: { cuisine, favourite, favouriteName, hates, drink }. */
export const tasteOf = seed => tasteFull(seed).out;

// ─── CHOOSING ─────────────────────────────────────────────────────────────────
const SITTING = { breakfast: ['b', 0], lunch: ['l', 1], dinner: ['d', 2], snack: ['s', 3], cake: ['k', 3] };
const inSeason = (d, q) => d.season === '-' ? 1 : d.season.includes('wsua'[q]) ? 1.7 : 0.12;
const PROPER = /^(Wiener|French|Greek|Swedish|Caesar|Niçoise|Philly|Cornish|Korean|Karelian|Jansson|Bircher|Black Forest|Peking|Cullen|Quiche L)/;
const low = s => PROPER.test(s) ? s : s[0].toLowerCase() + s.slice(1);
const mix = (a, b, t) => [16, 8, 0].reduce((o, k) => o | Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k, 0);

/** The forty-odd dinners a household knows how to make. A few change every four years. */
const books = new Map();
function repertoire(seed, era, cook, home) {
  const key = `${seed}|${era}|${cook}|${home}`; let set = books.get(key); if (set) return set;
  const t = tasteFull(seed); set = new Set(t.comfort);
  for (let i = 0; i < 22; i++) {
    const r = makeRng(seed, 2101000 + (home === 'parents' ? 9000 : 0) + i * 40 + Math.floor((era + i) / 6));        // each place in the book is refilled every sixth era
    set.add(draw(r, DISHES, d => /[ld]/.test(d.when) && !d.flags.includes('r') && !d.tags.includes(t.hates) ? t.love(d.cuisine) * (d.hard <= 1 + cook ? 1 : 0.1) : 0).id);
  }
  if (books.size > 300) books.clear();
  books.set(key, set); return set;
}

/** Everything the choice depends on. */
function contextOf(life, day) {
  const s = getDay(life.buf, day), age = day / YEAR, seed = life.masterSeed, t = tasteFull(seed), atHome = (s.housing ?? 0) === 0;
  const own = clamp(s.cooking ?? (age < 14 ? 2 : 18 + (age - 14) * 0.9) + (s.hobby === 9 || s.hobby2 === 9 ? 35 : 0), 0, 100);
  return { life, day, s, age, seed, t, atHome, own, q: seasonOf(seed, day), wealth: atHome ? life.parentWealth ?? 45 : s.housing === 1 ? Math.min(28, s.wealthLevel) : s.wealthLevel ?? 45, holiday: HOLIDAYS[doyOf(seed, day)] ?? null, weekday: day % 7, birthday: day > 0 && day % 365 === 0 };
}
/** Pick from the cookbook. place: home restaurant cafe takeaway canteen box grill */
function choice(c, sitting, place, r) {
  const { t, q, age } = c, letter = SITTING[sitting][0], small = age < 12, tiny = age < 3, W = c.wealth;
  const known = place === 'home' ? repertoire(c.seed, Math.floor(age / 4), Math.round((c.atHome ? t.parentCook : c.own) / 33), c.atHome ? 'parents' : 'own') : null;
  if (sitting === 'breakfast' && place === 'home') { const u = r(); if (!tiny && c.weekday < 5 && u < 0.3 && t.breakfast.when.includes('b')) return t.breakfast; }
  if (sitting === 'dinner' && place === 'home' && !tiny) { const u = r(); if (u < 0.045) return t.favourite; if (c.weekday === t.ritualDay && u < 0.4) return t.ritual; if (c.weekday === 6 && u < 0.2 && W > 30 && t.hates !== 'meat') return DISH.get('big_sunday_roast'); }
  // At home every dish has its turn: once in eleven days at most, or the week tastes of fried chicken.
  const every = place !== 'home' && place !== 'box' ? 1 : { b: 3, l: 9, d: 11 }[letter] ?? 4;
  return draw(r, BY_SITTING[letter], d => {
    if ((d.turn + t.shift + c.day) % every || d.tags.includes(t.hates)) return 0;
    const f = d.flags; if (tiny && !f.includes('m')) return 0;
    let k = inSeason(d, q);
    if (d.cuisine === 'breakfast' || d.cuisine === 'snack' || d.cuisine === 'cake') k *= sitting === 'lunch' || sitting === 'dinner' ? 0.25 : letter === 's' && d.cuisine === 'snack' ? 7 : 1.6; else k *= t.love(d.cuisine) ** (place === 'home' ? 1 : 0.55) * (sitting === 'breakfast' ? 0.45 : 1);
    if (small) k *= f.includes('k') ? 2.4 : 0.35;
    if (place === 'home') { if (f.includes('r')) return 0; k *= [1, W < 18 ? 0.25 : 1, W < 35 ? 0.06 : W / 90, W < 60 ? 0.01 : 0.25][d.cost] * (d.hard > 1 + (c.atHome ? t.parentCook : c.own) / 34 ? 0.12 : 1) * (known.has(d.id) ? 5 : sitting === 'breakfast' || letter === 's' || letter === 'k' ? 1 : 0.55); if (c.s.housing === 1) k *= d.hard ? 0.1 : 1.5; }
    else if (place === 'restaurant') k *= d.cost === 0 ? 0.12 : f.includes('r') ? 2.6 : d.hard > 1 ? 1.4 : 0.5;
    else if (place === 'cafe') { if (!f.includes('c')) return 0; }
    else if (place === 'takeaway') { if (!f.includes('t')) return 0; }
    else if (place === 'box') { if (!f.includes('o')) return 0; k *= W < 40 && d.cost > 1 ? 0.1 : 1; }
    else if (place === 'canteen') { if (f.includes('r') || d.cost > 1) return 0; }
    else if (place === 'grill') { if (!f.includes('g')) return 0; }
    return k;
  });
}
const BAD = [['Slightly burnt', 0x33241c, 0.55], ['Burnt', 0x231a16, 0.75], ['Oversalted', 0xf2e3c6, 0.15], ['Undercooked', 0xf2d9c0, 0.3], ['Collapsed', 0x8c6a4a, 0.15], ['Lukewarm', 0xcfc0a0, 0.12], ['Improvised', 0x9c7a55, 0.12], ['Rubbery', 0xd9b48a, 0.2]];
const RAW = ['breakfast', 'snack'];
/** A dish with somebody's skill behind it. skill null = professionals. */
function plate(c, d, sitting, r, skill, o = {}) {
  let quality = skill == null ? 0.55 + r() * 0.35 + (c.wealth > 60 ? 0.08 : 0) : 0.325 + skill / 165 - d.hard * 0.05 + (r() - 0.5) * 0.62, name = d.name, colors = d.colors;
  if (skill != null && quality < 0.27 && !(d.hard === 0 && RAW.includes(d.cuisine) && !/toast|egg/i.test(name)) && !/,/.test(name)) {
    const [word, ink, amount] = d.cuisine === 'cake' ? pick(r, [BAD[0], BAD[4], BAD[4], BAD[3]]) : d.shape === 'soup' ? pick(r, [BAD[2], BAD[5], BAD[6]]) : /salad|sandwich|slaw/i.test(name) ? BAD[6] : pick(r, BAD.filter(b => b[0] !== 'Collapsed'));
    name = `${word} ${low(name)}`; colors = colors.map(x => mix(x, ink, amount));
  }
  if (d.id === c.t.favourite.id) quality += 0.1;
  const steam = d.flags.includes('h') || d.vessel === 'pan';
  return { id: d.id, name, icon: d.icon, cuisine: d.cuisine, meal: sitting, look: { vessel: d.vessel, shape: d.shape, colors, steam, ...o.look }, drink: o.drink === undefined ? drinkFor(c, sitting, r, o.place) : o.drink, quality: Math.round(clamp(quality) * 100) / 100, favourite: d.id === c.t.favourite.id };
}
function drinkFor(c, sitting, r, place) {
  const { t, age, s } = c, u = r(), warm = c.q === 2;
  if (age < 1) return 'milk'; if (age < 3) return u < 0.5 ? 'milk' : 'water';
  if (age < 14) return sitting === 'breakfast' ? (u < 0.45 ? 'milk' : u < 0.75 ? 'hot chocolate' : 'orange juice') : place === 'restaurant' || place === 'party' ? (u < 0.5 ? 'cola' : 'lemonade') : u < 0.55 ? 'water' : u < 0.8 ? 'apple juice' : 'milk';
  if (sitting === 'breakfast' || sitting === 'cake') return age < 17 ? (u < 0.4 ? 'orange juice' : u < 0.7 ? 'tea' : 'milk') : u < 0.78 ? t.hot : u < 0.9 ? 'orange juice' : 'water';
  if (sitting === 'snack' || sitting === 'lunch') return u < 0.6 ? 'water' : u < 0.75 ? t.hot : warm ? 'iced tea' : 'apple juice';
  const wine = ['red wine', 'white wine', 'beer', 'cider'].includes(t.evening);
  if (age < 18) return u < 0.6 ? 'water' : 'cola';
  if (wine) return s.addiction ? (u < 0.6 ? 'water' : 'alcohol-free beer') : u < (place === 'restaurant' || place === 'feast' ? 0.75 : c.weekday > 4 ? 0.5 : 0.22) ? t.evening : 'water';
  return u < 0.5 ? t.evening : 'water';
}

const SMALL = /^(birth|sleep|wake)/;
const night = slot => slot >= 48;
/** Which sitting and where, or null. Known scenes first; new ones are read by their pose, place and hour. */
function sceneOf(id, loc, pose, slot) {
  const sitting = slot < 20 ? 'breakfast' : slot < 40 ? 'lunch' : slot < 46 ? 'cake' : 'dinner';
  if (/^(parent_feed_baby|night_feeding|night_feeding_self|baby_feeding)$/.test(id)) return ['baby'];
  if (/birthday/.test(id) && !/gift|shop|wake/.test(id)) return ['birthday'];
  if (/toddler_highchair/.test(id)) return ['home', slot < 20 ? 'breakfast' : slot < 36 ? 'lunch' : 'dinner'];
  if (/hospital_meal/.test(id)) return ['hospital'];
  if (/^sick_/.test(id) && /soup|eat|tea|broth|breakfast/.test(id)) return ['sick'];
  if (/^care_/.test(id) && (pose === 'sit_eat' || /breakfast|dinner|lunch|tea/.test(id))) return ['care', slot < 16 ? 'breakfast' : 'dinner'];
  if (/kindergarten_lunch|school_lunch/.test(id) || (loc === 'school/cafeteria' && pose === 'sit_eat')) return ['school'];
  if (/food_poisoning/.test(id)) return null;
  if (/cooking_contest|hobby_cooking|learn_to_cook/.test(id)) return ['ambitious'];
  if (/work_barista/.test(id)) return ['pour', 'cappuccino'];
  if (/work_(kitchen|chef|cook)/.test(id) || (loc === 'restaurant_kitchen' && pose === 'cook')) return ['restaurant', slot < 36 ? 'lunch' : 'dinner'];
  if (/hobby_baking|bake_|baking|_bake\b/.test(id) || (loc === 'bakery' && pose === 'cook')) return ['bake'];
  if (/bakery/.test(id) || (loc === 'bakery' && /eat|idle|talk/.test(pose))) return ['pastry'];
  if (/morning_coffee/.test(id)) return ['pour', 'hot'];
  if (/tea_break|_tea\b|^tea_|kettle/.test(id)) return ['pour', 'tea'];
  if (/drink_alone|nightcap/.test(id)) return ['pour', 'night'];
  if (/snowed_in|hot_chocolate|cocoa/.test(id)) return ['pour', 'cocoa'];
  if (/lemonade/.test(id)) return ['pour', 'lemonade'];
  if (/rooftop_drinks|new_year.*(toast|midnight|party)|toast/.test(id) && !/french_toast/.test(id)) return ['pour', /new_year|toast/.test(id) ? 'champagne' : 'bar'];
  if (loc === 'cinema' && !/work|clean/.test(id)) return ['cinema'];
  if (/pizza/.test(id)) return ['pizza'];
  if (/barbecue|bbq|grill/.test(id)) return ['grill'];
  if (/picnic|lunch_bench|pack_lunch/.test(id)) return ['box', 'lunch'];
  if (/trick_or_treat|candy/.test(id)) return ['sweets'];
  if (/ice_cream/.test(id)) return ['icecream'];
  if (/dorm_noodles|instant/.test(id)) return ['noodles'];
  if (/valentine_single/.test(id)) return ['chocolates'];
  if (/retirement_party|wedding_(party|dinner|reception|cake|dance)|graduation_party|housewarming|surprise_party/.test(id)) return ['party', /wedding/.test(id) ? 'wedding' : 'cake'];
  if (/party/.test(id) && !/dinner/.test(id)) return ['party', 'food'];
  if (/tray_dinner|microwave/.test(id)) return ['takeaway', 'dinner'];
  if (/pancake/.test(id)) return ['pancakes'];
  if (/new_year_brunch|brunch/.test(id)) return ['home', 'breakfast'];
  if (/^home\/(living_room|children_room)|^dorm/.test(loc) && !/sick/.test(id) && /cartoon|_tv|tv_|watch|movie|series|video_game|gaming|sofa|couch|homework|sleepover|board_game|game_night|rainy/.test(id) && (hash(id + slot) & 7) < 5) return ['home', 'snack'];
  if (/leftover|midnight_snack|fridge|snack/.test(id)) return ['home', 'snack'];
  if (loc === 'campsite' && /cook|eat|breakfast|dinner|marsh/.test(id + pose)) return ['camp'];
  if (/^(festival|amusement_park|city_square|market)$/.test(loc) && /eat|stroll|snack|food|date|family/.test(id + pose)) return ['fair'];
  if (/bar$|nightclub|karaoke/.test(loc) && !/^work|clean|sweep/.test(id) && !/cry|dance|sing|clean|carry/.test(pose)) return ['pour', 'bar'];
  if (loc === 'cafe' && !/^work_(?!lunch|write)/.test(id) && !/clean|carry|cook|cry/.test(pose)) return ['cafe', slot];
  if (loc === 'restaurant' && !/^work/.test(id) && /sit|talk|cheer/.test(pose)) return ['restaurant', slot < 36 ? 'lunch' : 'dinner'];
  if (/^(airplane|train|train_station|airport|boat)$/.test(loc) && /eat|drink/.test(id + pose)) return ['takeaway', slot < 36 ? 'lunch' : 'dinner'];
  if (loc === 'cafeteria' && pose === 'sit_eat') return ['office'];
  if (loc === 'university/cafeteria' && pose === 'sit_eat') return ['canteen'];
  if (loc === 'hotel' && pose === 'sit_eat') return ['hotel'];
  if (pose === 'sit_drink' || pose === 'drink') return ['pour', night(slot) ? 'evening' : 'hot'];
  if (/breakfast/.test(id)) return ['home', 'breakfast']; if (/lunch/.test(id)) return ['home', 'lunch']; if (/dinner|supper/.test(id)) return ['home', 'dinner'];
  if (pose === 'sit_eat' && /^(park|beach|lake|forest|mountain|river|allotment|countryside)$/.test(loc)) return ['box', 'lunch'];
  if ((pose === 'sit_eat' || pose === 'cook') && !/^(work|sleep)/.test(id) && !SMALL.test(id)) return ['home', sitting];
  return null;
}
const loc0 = e => e.location === 'restaurant_kitchen' || /^work/.test(e.sceneId);
const HOSTS = /grandparents_visit|visit_parents|dinner_party|friend/;

/** What there is to eat or drink in this scene, or null. */
export function mealFor(life, day, slot, entry) {
  if (!entry?.sceneId) return null;
  const at = sceneOf(entry.sceneId, entry.location ?? '', entry.pose ?? '', slot);
  if (!at) return null;
  const [place, sub] = at, c = contextOf(life, day), id = entry.sceneId, { t, age, s, seed } = c;
  const loose = makeRng(seed, 2280000 + hash(id + day) % 19000);                       // things ordered, once per scene and day
  const from = (list, sitting, o = {}) => plate({ ...c, wealth: 40 }, pick(o.r ?? loose, list), sitting, loose, null, o);
  const roll = sitting => makeRng(seed, 2120000 + day * 4 + SITTING[sitting][1]);      // the same for the cook and for the table
  if (place === 'baby' || (age < 0.5 && !/parent|child/.test(id))) return { ...from(BABY, 'snack', { drink: null, r: makeRng(seed, 2120000 + day * 4 + Math.min(2, slot >> 4)) }), quality: 0.9, favourite: false };
  if (age < 1 && place !== 'birthday' && place !== 'hospital') return { ...from(PUREE, 'snack', { drink: 'milk', r: roll('dinner') }), quality: 0.6 };
  if (place === 'pour') {
    const kid = age < 16, dry = kid || s.addiction && sub !== 'night' || age < 18;
    const name = sub === 'cappuccino' ? pick(loose, ['cappuccino', 'espresso', 'coffee with milk', 'cappuccino']) : sub === 'cocoa' ? 'hot chocolate' : sub === 'lemonade' ? 'lemonade' : sub === 'tea' ? (kid ? 'hot chocolate' : /tea/.test(t.hot) ? t.hot : 'tea') : sub === 'hot' ? (kid ? 'hot chocolate' : t.hot)
      : sub === 'champagne' ? (dry ? 'elderflower cordial' : 'champagne') : dry ? pick(loose, ['cola', 'lemonade', 'apple juice']) : sub === 'night' ? pick(loose, ['whisky', 'red wine', 'whisky']) : sub === 'evening' ? t.evening : loose() < 0.7 ? t.bar : pick(loose, ['beer', 'cocktail', 'red wine', 'cider', 'gin and tonic']);
    return sip(name, clamp(0.45 + loose() * 0.4));
  }
  const near = Math.min(day % 365, 365 - day % 365) < 8;
  if (place === 'birthday' && !near) return from(DISHES.filter(d => d.cuisine === 'cake' && d.vessel === 'cake' && !d.tags.includes(t.hates)), 'cake', { place: 'party', look: { vessel: 'cake', candles: 7 } });
  if (place === 'birthday' || (c.birthday && place === 'home' && sub === 'dinner')) {
    const years = Math.max(1, Math.round(age)), r = makeRng(seed, 2270000 + years);
    if (/dinner/.test(id) && place === 'birthday' && years > 17 && slot < 56) { const d = choice({ ...c, wealth: Math.max(c.wealth, 60) }, 'dinner', 'restaurant', roll('dinner')); return plate(c, d, 'dinner', loose, null, { place: 'restaurant' }); }
    const d = years > 1 && years < 11 && r() < 0.75 ? KIDCAKE[(years + seed) % KIDCAKE.length] : r() < 0.35 ? t.birthday : pick(r, DISHES.filter(x => x.cuisine === 'cake' && x.vessel === 'cake' && !x.tags.includes(t.hates)));
    const m = plate(c, d, 'cake', r, years < 18 ? t.parentCook : null, { look: { vessel: 'cake', candles: years <= 12 ? years : 6 + years % 7 }, place: 'party' });
    return { ...m, name: years === 1 ? 'First birthday cake, worn as a hat' : `${m.name} with ${years} candle${years === 1 ? '' : 's'}`, icon: '🎂' };
  }
  if (place === 'hospital') return { ...from(HOSPITAL, slot < 16 ? 'breakfast' : slot < 36 ? 'lunch' : 'dinner', { drink: 'water' }), quality: Math.round((0.1 + loose() * 0.2) * 100) / 100 };
  if (place === 'sick') return from(SICKBED, 'lunch', { drink: 'tea', r: makeRng(seed, 2120000 + day * 4 + 3) });
  if (place === 'care') return sub === 'breakfast' ? from([CARE[0], CARE[0], CARE[1], CARE[2], CARE[8]], 'breakfast', { drink: 'tea' }) : c.holiday && FEAST[c.holiday] && loose() < 0.7 ? { ...from(FEAST[c.holiday], 'dinner', { drink: 'tea' }), quality: 0.45 } : from(CARE.slice(3), 'dinner', { drink: 'tea' });
  if (place === 'school') return { ...from([SCHOOL[(day * 5 + seed) % SCHOOL.length], ...SCHOOL], 'lunch', { drink: loose() < 0.5 ? 'milk' : 'water' }), quality: Math.round((0.2 + loose() * 0.35) * 100) / 100 };
  if (place === 'camp') return from(CAMP, slot < 18 ? 'breakfast' : 'dinner', { drink: slot < 18 ? (age < 16 ? 'hot chocolate' : 'coffee') : 'water' });
  if (place === 'cinema') return from(CINEMA, 'snack', { drink: age < 18 || loose() < 0.6 ? 'cola' : 'water' });
  if (place === 'fair') return from(FAIR, 'snack', { drink: null });
  if (place === 'sweets') return from([{ ...DISH.get('doughnut'), id: 'halloween_sweets', name: 'Halloween sweets, already sorted', icon: '🍬', vessel: 'basket', shape: 'pieces', colors: [INK.O, INK.U, INK.L, INK.R], flags: '' }], 'snack', { drink: null });
  if (place === 'chocolates') return from([{ ...DISH.get('dark_chocolate_two_squares'), id: 'discount_chocolates', name: 'Discount chocolates', vessel: 'box', shape: 'pieces', colors: [INK.H, INK.D, INK.C], flags: '' }], 'snack', { drink: age < 18 ? 'milk' : s.addiction ? 'tea' : 'red wine' });
  if (place === 'noodles') return plate(c, DISH.get('instant_noodles'), 'dinner', loose, 60, { drink: 'water' });
  if (place === 'icecream') return from(DISHES.filter(d => /^ice_cream/.test(d.id)), 'snack', { drink: null });
  if (place === 'party') {
    if (sub === 'wedding') return { ...from([{ ...DISH.get('strawberry_shortcake'), id: 'wedding_cake', name: 'Wedding cake, three floors', icon: '🍰', shape: 'stack', colors: [INK.W, INK.P, INK.Y], flags: '' }], 'cake', { drink: age < 18 || s.addiction ? 'lemonade' : 'champagne' }), quality: 0.85 };
    if (sub === 'cake') return from(DISHES.filter(d => d.cuisine === 'cake' && d.vessel === 'cake' && !d.tags.includes(t.hates)), 'cake', { drink: age < 18 || s.addiction ? 'lemonade' : 'champagne' });
    return from(PARTY, 'snack', { drink: age < 18 ? 'cola' : s.addiction ? 'lemonade' : t.bar });
  }
  if (place === 'pancakes') return plate(c, pick(roll('breakfast'), ['pancakes_with_syrup', 'blueberry_pancakes', 'crepes_with_lemon', 'waffles_with_cream', 'potato_pancakes_with_apple_sauce'].map(k => DISH.get(k))), 'breakfast', roll('breakfast'), cookOf(c));
  if (place === 'pizza') { const p = DISHES.filter(d => /^pizza/.test(d.id) && !d.tags.includes(t.hates)); return plate(c, pick(roll('dinner'), p.length ? p : [DISH.get('naan_with_everything')]), 'dinner', loose, null, { look: { vessel: 'box' } }); }
  if (place === 'bake') { const r = makeRng(seed, 2280000 + hash('bake' + day) % 19000), d = draw(r, DISHES.filter(x => x.cuisine === 'cake' && !/ice_cream|jelly|doughnut/.test(x.id) && !x.tags.includes(t.hates)), x => inSeason(x, c.q) * (x.hard <= 1 + c.own / 40 ? 1 : 0.2) * (x.id === 'sourdough_loaf' && /bread/.test(id) ? 6 : 1)); return plate(c, d, 'cake', r, /work/.test(id) ? null : c.own + (s.hobby === 21 ? (s.hobbySkill ?? 30) * 0.4 : 0), { drink: null }); }
  if (place === 'pastry') return from(DISHES.filter(d => ['croissant', 'cinnamon_roll', 'doughnut', 'muffin', 'pretzel_with_butter', 'plum_cake', 'poppy_seed_roll', 'cheese_bread'].includes(d.id)), 'snack', { drink: age < 14 ? null : t.hot });
  if (place === 'ambitious') { const r = roll('dinner'), d = draw(r, DISHES, x => /[d]/.test(x.when) && x.hard >= 2 && !x.tags.includes(t.hates) ? t.love(x.cuisine) ** 0.5 * inSeason(x, c.q) : 0); return plate(c, d, 'dinner', r, c.own); }
  if (place === 'cafe') {
    if (/coffee|talk|break|friend|write|work/.test(id + entry.pose) && !/lunch/.test(id) && loose() < 0.62) return sip(age < 15 ? 'hot chocolate' : c.q === 2 && loose() < 0.4 ? 'iced coffee' : loose() < 0.6 ? t.hot : pick(loose, ['cappuccino', 'coffee with milk', 'tea', 'hot chocolate', 'smoothie']), 0.6);
    const sitting = /lunch/.test(id) ? 'lunch' : slot < 18 ? 'breakfast' : slot < 34 && loose() < 0.45 ? 'lunch' : 'cake';
    return plate(c, choice(c, sitting, 'cafe', loose), sitting, loose, null, { drink: age < 15 ? 'hot chocolate' : t.hot });
  }
  if (loc0(entry) && place === 'restaurant') return { ...plate(c, choice({ ...c, wealth: 65 }, sub, 'restaurant', loose), sub, loose, null, { drink: null }) };
  if (place === 'restaurant') { const d = c.holiday === 'valentine' && /valentine/.test(id) ? pick(loose, FEAST.valentine) : choice({ ...c, wealth: Math.max(35, c.wealth) }, sub, 'restaurant', loose); return plate(c, d, sub, loose, null, { place: 'restaurant' }); }
  if (place === 'hotel') return plate(c, choice({ ...c, wealth: 70 }, slot < 24 ? 'breakfast' : 'dinner', 'cafe', loose) , slot < 24 ? 'breakfast' : 'dinner', loose, null);
  if (place === 'canteen') return plate({ ...c, wealth: 30 }, choice(c, 'lunch', 'canteen', loose), 'lunch', loose, 45);
  if (place === 'grill') return plate(c, choice(c, 'dinner', 'grill', roll('dinner')), 'dinner', roll('dinner'), cookOf(c), { drink: age < 18 ? 'lemonade' : s.addiction ? 'water' : 'beer' });
  if (place === 'takeaway') return plate({ ...c, wealth: 35 }, choice(c, sub, 'takeaway', loose), sub, loose, 40, { look: { vessel: 'box' } });
  if (place === 'office' || place === 'box') {
    // Yesterday's dinner travels well.
    if (place === 'office' && day > 1 && loose() < 0.34) { const y = dinnerOn(contextOf(life, day - 1)); if (!['cake', 'cone'].includes(y.look.vessel) && !/^Leftover/.test(y.name)) return { ...y, name: `Leftover ${low(y.name)}`, meal: 'lunch', look: { ...y.look, vessel: 'box', steam: false }, drink: 'water', quality: Math.round(y.quality * 88) / 100 }; }
    const r = place === 'box' ? roll('lunch') : loose, d = place === 'office' && loose() < 0.5 ? choice(c, 'lunch', 'canteen', r) : choice(c, 'lunch', 'box', r);
    return plate(c, d, 'lunch', r, place === 'office' ? 50 : cookOf(c), { look: place === 'box' && d.vessel !== 'cone' ? { vessel: /picnic/.test(id) ? 'basket' : 'box', steam: false } : {} });
  }
  // At home, or at somebody's table.
  if (HOSTS.test(id) && entry.location === 'friend_home') { const d = choice({ ...c, atHome: true, wealth: 55 }, sub === 'cake' ? 'cake' : 'dinner', 'home', loose), m = plate(c, d, sub === 'cake' ? 'cake' : 'dinner', loose, /grandparents/.test(id) ? 85 : 30 + loose() * 60, { place: 'restaurant' }); return /grandparents/.test(id) && !/^(Burnt|Slightly|Over|Under)/.test(m.name) ? { ...m, name: `Grandmother’s ${low(m.name)}` } : m; }
  if (sub === 'dinner') return dinnerOn(c);
  const r = roll(sub);
  if (c.holiday === 'new_year' && sub === 'breakfast') return plate(c, pick(r, FEAST.new_year), 'breakfast', r, cookOf(c));
  return plate(c, choice(c, sub, 'home', r), sub, r, cookOf(c));
}
/** Who stands at the stove today: a parent, the other half, or the star. */
function cookOf(c) { if (c.atHome && c.age < 19) return c.t.parentCook; if ((c.s.married || c.s.inRelationship) && c.s.housing > 1 && makeRng(c.seed, 2280000 + hash('cook' + c.day) % 19000)() < (c.own > c.t.spouseCook + 10 ? 0.25 : 0.5)) return c.t.spouseCook; return c.own; }
/** Tonight's dinner at home: the same whether it is being cooked, eaten or remembered. */
function dinnerOn(c) {
  const r = makeRng(c.seed, 2120000 + c.day * 4 + 2), feast = c.age > 2 && c.holiday && c.holiday !== 'valentine' ? FEAST[c.holiday] : null, skill = cookOf(c);
  if (feast && r() < 0.92) return plate(c, feast[r() < 0.6 ? hash('feast' + c.seed + c.holiday) % feast.length : Math.floor(r() * feast.length)], 'dinner', r, Math.max(skill, 45), { place: 'feast' });
  return plate(c, choice(c, 'dinner', 'home', r), 'dinner', r, skill);
}
