// life.js — Deterministic procedural life story generator.
// Same masterSeed → identical output on any platform (mulberry32 + splitmix32).
//
// Shape of the model
//   Slow variables (health, happiness, stress, wealth, ...) relax daily toward an equilibrium
//   computed from the person's situation. Events push them around.
//   Random events are competing hazards: each has a rate per year, the rates are summed, and one
//   uniform draw per day decides whether something happens and which. No event can starve another,
//   and list order does not matter. Rates are re-evaluated every REFRESH days and after any event.
//   Everything with a known date (school, weddings, deaths of others, ...) sits in an agenda.

import { birthDoy, climateOf, dayWeather } from './world.js';   // a cycle: use these inside functions only
import { ADVENTURES, taste } from './adventures.js';
import { MARKS, GRIEF, OVERCOME, THEMES, TIES, CAUSES, DRIVEN, GRUDGE, HEIRLOOMS, MADE, inTheme, shift, tieOn, tieWhy, hash } from './stories.js';

// ─── PRNG ─────────────────────────────────────────────────────────────────────

function splitmix32(h) {
  h = (h + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// Returns a mulberry32 RNG seeded from (masterSeed, day).
// Any day is independently reproducible — no need to simulate prior days.
export function makeRng(masterSeed, day) {
  return makeNpcRng(splitmix32((masterSeed >>> 0) ^ Math.imul(day | 0, 0x9e3779b9)));
}

// Mulberry32 seeded from a fixed value (not day-keyed).
function makeNpcRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let z = Math.imul(s ^ (s >>> 15), 1 | s);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

// Offsets of makeRng(masterSeed, n) used here:
//   0–36500 daily draws   -1 traits   -2 family layout   -3 life plan (childhood dates, wishes)   -4 goals, quirks, season 2 dates   -6 family life of season 3   -7 heirlooms
//   Taken elsewhere: -5 seasons.js (age at the start)   -10 habits, -11 chapters, -12 epitaph (chronicle.js). Two uses of one offset give the same numbers: take a new one.
// NPC streams are salted seeds, see SALT.
const SALT = {
  mother: 0x00010000, father: 0x00020000,
  maternal_grandmother: 0x00030000, maternal_grandfather: 0x00040000,
  paternal_grandmother: 0x00050000, paternal_grandfather: 0x00060000,
  sibling: 0x00070000,            // + index * 0x10000 (up to 3)
  self: 0x000b0000,               // protagonist's own name
  friend: 0x01000000, child: 0x02000000, partner: 0x03000000,   // + lifetime index
  coworker: 0x04000000, pet: 0x05000000, grandchild: 0x06000000, aptitude: 0x07000000 /* + hobby */, late: 0x08000000, great_grandchild: 0x09000000,   // late: events that wait for their weather
};

function deriveNpcSeed(masterSeed, salt) {
  return splitmix32(splitmix32(masterSeed >>> 0) ^ (salt >>> 0));
}

const YEAR = 365.25;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// ─── NAMES ────────────────────────────────────────────────────────────────────

const FEMALE = ('Ada Agnes Alba Alice Amara Amina Anika Anna Astrid Aya Beatrix Bianca Birgit Camille Carmen Cecilia Chiara Clara Cora Dalia ' +
  'Daphne Delia Edith Eleni Elena Eliza Elsie Esme Esther Eva Farah Fatima Fiona Flora Freya Gemma Greta Hana Harriet Hazel Helen Ida Imogen ' +
  'Ines Ingrid Iris Isla Ivy Jana Joan Josephine June Kaya Keiko Laila Leah Leila Lena Lila Linnea Lucia Mabel Maeve Magda Maja Marta Matilda ' +
  'Maya Mei Mina Mira Miriam Nadia Naomi Nell Nina Noor Nora Odette Olga Olive Paloma Pearl Petra Phoebe Priya Rhea Rosa Ruth Sadie Salma Selma ' +
  'Simone Sofia Stella Sunita Tamar Thea Tilda Uma Vera Viola Wanda Willa Yara Yasmin Zelda Zoe ' +
  'Abena Adwoa Aiko Ainhoa Aisling Akua Alma Amandine Anahit Anouk Araceli Asha Ayesha Ayla Aylin Benedetta Branka Bronwen Chiamaka Chidinma Concha Dagny ' +
  'Danica Deepa Defne Dilnoza Dorottya Dunya Efua Eilidh Ekaterina Elif Emine Esperanza Etta Fumiko Galina Ghada Gintare Guadalupe Gudrun Halina Hanan ' +
  'Haruka Hinemoa Ifeoma Ilse Irina Ixchel Jadwiga Jasna Jing Jiwoo Kalina Katya Kirsi Lan Leilani Ludmila Lupe Maarit Mahalia Malala Manon Marisol Mehwish ' +
  'Milena Minh Mireille Nadezhda Nayeli Ngozi Nilufar Nuria Oksana Orla Padma Parvati Pilar Rania Roza Rukmini Saoirse Shirin Sigrid Siobhan Sora Sunniva ' +
  'Svetlana Tala Tanvi Tatiana Tove Tuuli Umay Valentina Wren Xiomara Yejin Yuki Zahra Zainab Zofia Zuzana').split(' ');
const MALE = ('Aaron Abel Adrian Ahmed Alfred Amir Anders Andre Anton Arjun Arlo Arthur Asher August Basil Ben Bruno Caleb Carlos Caspian Cedric Cyrus ' +
  'Dani David Desmond Diego Dmitri Edgar Edwin Eli Elias Emil Enzo Ernest Ezra Felix Finn Franz George Gideon Gustav Hamza Hassan Hector Henry ' +
  'Hiro Hugo Ian Idris Igor Isaac Ivan Jack Jamal Jasper Jonah Joel Jorge Jules Kai Karim Kenji Klaus Lars Leo Leon Levi Lorenzo Louis Luca Lucas ' +
  'Malik Marcel Marco Mateo Max Milo Moses Nathan Nico Noah Oliver Omar Oscar Otis Otto Pablo Paul Pavel Percy Peter Rafael Ravi Remy Rohan Roman ' +
  'Rufus Sam Samir Saul Silas Simon Stefan Sven Tariq Theo Thomas Tobias Tomas Uri Victor Vincent Walter Wes Wilfred Yann Yusuf Zane ' +
  'Abdullah Aidan Ajay Alasdair Alejandro Ambrose Aram Arne Ashkan Babak Bao Bartosz Benedikt Bilal Bjarne Bogdan Callum Chidi Chinedu Cormac Danylo Darius ' +
  'Dawit Dieter Dragan Duncan Ebbe Efrain Eino Emeka Emre Ernesto Esteban Evander Farid Fergus Fernando Florian Fyodor Gaspard Giorgio Goran Grigor Gwilym ' +
  'Haruto Heikki Hieu Horatio Ignacio Ilya Imran Iosif Istvan Jabari Janek Javier Jin Joaquin Joao Kaito Kamal Kareem Kofi Kwame Laszlo Lech Liam Luka ' +
  'Magnus Manu Marek Matteo Mehmet Mikhail Mirza Moana Nasser Nikhil Nils Obinna Olumide Orhan Osman Ottavio Pascal Pedro Piotr Quang Radek Rashid Rasmus ' +
  'Reza Rio Rodrigo Ruben Salvador Sanjay Seamus Selim Seung Sione Soren Sota Stelios Tadeusz Takeshi Tane Teemu Thabo Tibor Umar Vikram Viktor Vito ' +
  'Wei Wiremu Yaw Yosef Zoltan').split(' ');
const LAST = ('Abbott Adler Ahmadi Almeida Amsel Andersson Arden Baptiste Barlow Bauer Becker Bell Berg Birch Blom Boateng Bright Brook Cardoso Castellan ' +
  'Chen Cohen Conti Costa Crane Dahl Darwish Delgado Diaz Dover Dubois Duran Ekberg Ellis Falk Farrow Fischer Flores Fontaine Frost Garcia Gold Grant ' +
  'Haas Haddad Hale Hansen Hart Hashimoto Holm Ibrahim Iyer Jansen Kaplan Kato Keller Khan Kim Kowalski Kumar Lacroix Lark Laurent Levin Lindqvist ' +
  'Lopez Lund Marsh Martin Mbeki Mendes Mercer Meyer Mizrahi Moreau Moreno Murray Nakamura Navarro Nguyen Novak Okafor Olsen Ortega Osei Park Patel ' +
  'Pereira Petrov Quinn Rahman Ramos Reyes Rossi Rowe Sato Schmidt Shaw Silva Singh Sokolov Stone Suzuki Tanaka Thorne Torres Vance Varga Vogel ' +
  'Wade Ward Weaver Weiss Winter Wolff Wren Yilmaz Zeller Zhou ' +
  'Abe Achterberg Adeyemi Afolabi Aguilar Akhtar Alvarez Amadi Antonov Appiah Arslan Asante Avci Balogun Banerjee Barbieri Baumann Benali Bergstrom Bernard ' +
  'Bianchi Bielski Bondar Byrne Callaghan Campbell Castro Chanda Charalambous Choi Chowdhury Davies Demir Desai Dimitrov Doan Dogan Doyle Dvorak Eze ' +
  'Fairweather Farouk Ferrari Finch Fitzgerald Fonseca Fujita Gallo Gashi Gebre Georgiou Ghosh Gomes Gupta Gustafsson Hamid Hoang Horvat Hughes Hussain ' +
  'Ishikawa Ivanova Jensen Johansson Jovanovic Jung Kamau Kapoor Karlsson Kaya Kipkemboi Klein Koroma Koskinen Kovacs Krause Kruger Larsen Le Lehtinen Lim ' +
  'Lindgren Lombardi Macleod Maeda Mahlangu Malhotra Marino Matsuda Mensah Milosevic Molina Mori Mutasa Nagy Ncube Nielsen Nowak Nwosu Obi Oduya Ogawa Onyango ' +
  'Orlov Papadakis Peeters Pham Popescu Quispe Rasmussen Riedel Rojas Romano Ruiz Saito Salazar Santos Sharma Shevchenko Simmons Soto Sutherland Szabo ' +
  'Takahashi Tamm Tesfaye Thapa Toth Tran Traore Tui Ueda Vargas Vasquez Virtanen Volkov Wang Whitlock Wojcik Wong Yamamoto Yeo Zhang Zielinski').split(' ');
const PETS = ('Biscuit Pepper Mochi Olive Rufus Juno Pickle Waffles Moss Bean Clover Domino Figaro Ginger Hopper Lemon Maple Noodle Otto Peanut ' +
  'Pixel Poppy Radish Socks Sprout Tofu Truffle Turnip Velcro Ziggy Comet Captain Duchess Marble Button Pudding').split(' ');
const PLACES = ('Seahaven Port Amity|Larkspur|Old Mill|Harrow Bay|Copperfield|Brindle|Saltmarsh|Eastwick Falls|Pinewater|Vellum|Kestrel Point|' +
  'Lower Dunmore|Marigold|Tinder Hill|Greywater|Orchard End|Quillon|Bellweather|Stonebridge|Little Norway|Lantern Cove|Westering|Foxglove|Amber Lake|' +
  'Mossford|Upper Dunmore|Gullane Sands|Nettlebed|Sugarloaf|Thistledown|Cinder Falls|Long Acre|Halcyon Heights|Rookery|Merrow|Candlewick|Blue Anchor|' +
  'Hollow Oak|Santa Aurelia|Vetch Green|Port Clement|Windlass|Juniper Flats|Marrowbone|Silverdale|Penny Cross|Tidewell|Ashby Junction|Clementine|Oxbow|' +
  'Little Lisbon|Starling Hill|Pebble Beach|Fernhollow|Dry Creek|Great Snoring|Moonfleet|Ravensgate|Applecross|Sunday Harbour|Tamarind Bay')
  .replace('Seahaven Port Amity', 'Port Amity').split('|');

// Careers: 'workplace|entry/mid/senior/top title|1 if it needs a degree'. The workplace is a location id.
const CAREERS = [null,
  `supermarket|Cashier/Senior Cashier/Checkout Supervisor/Supermarket Manager
   restaurant|Waiter/Head Waiter/Restaurant Manager/Restaurant Director
   cafe|Barista/Head Barista/Cafe Manager/Coffee Chain Director
   office|Junior Receptionist/Receptionist/Front Desk Supervisor/Facilities Director
   salon|Salon Assistant/Hairdresser/Senior Hairdresser/Salon Director
   barber|Barber's Apprentice/Barber/Master Barber/Barbershop Director
   transit|Trainee Bus Driver/Bus Driver/Senior Bus Driver/Transit Operations Chief
   care_home|Care Assistant/Care Worker/Senior Care Worker/Care Home Manager
   hotel|Bellhop/Hotel Clerk/Concierge/Hotel Manager
   store|Shop Assistant/Senior Shop Assistant/Store Manager/Retail Director
   airplane|Junior Flight Attendant/Flight Attendant/Purser/Cabin Crew Director
   restaurant_kitchen|Kitchen Porter/Line Cook/Sous Chef/Head Chef
   bar|Barback/Bartender/Bar Manager/Nightlife Director
   post_office|Mail Sorter/Postal Carrier/Senior Postal Carrier/Postmaster
   fire_station|Probationary Firefighter/Firefighter/Fire Lieutenant/Fire Chief
   police_station|Police Cadet/Police Officer/Police Sergeant/Police Chief
   call_center|Call Centre Agent/Senior Call Centre Agent/Call Centre Team Leader/Head of Customer Service
   daycare|Nursery Assistant/Childminder/Senior Childminder/Daycare Director
   swimming_pool|Pool Attendant/Lifeguard/Head Lifeguard/Leisure Centre Manager
   gym|Gym Attendant/Fitness Instructor/Personal Trainer/Head Coach
   laundromat|Laundry Attendant/Cleaner/Cleaning Supervisor/Head of Housekeeping
   train_station|Ticket Clerk/Train Conductor/Senior Conductor/Station Master
   zoo|Trainee Zookeeper/Zookeeper/Senior Zookeeper/Zoo Director
   museum|Cloakroom Attendant/Museum Guard/Tour Guide/Head of Visitor Services`,
  `office|Junior Accountant/Accountant/Senior Accountant/Chief Financial Officer|1
   school/classroom|Trainee Teacher/Teacher/Senior Teacher/Head Teacher|1
   hospital|Student Nurse/Nurse/Senior Nurse/Head Nurse|1
   hospital/room|Junior Doctor/Doctor/Consultant Doctor/Chief of Medicine|1
   office|Junior Engineer/Engineer/Senior Engineer/Chief Engineer|1
   courthouse|Junior Lawyer/Lawyer/Senior Lawyer/Law Firm Partner|1
   office/conference|Junior Analyst/Analyst/Senior Analyst/Chief Analyst|1
   office|Junior Programmer/Programmer/Senior Programmer/Chief Technology Officer|1
   office|Junior Architect/Architect/Senior Architect/Chief Architect|1
   doctor_office|Trainee Pharmacist/Pharmacist/Senior Pharmacist/Chief Pharmacist|1
   office|Junior Civil Servant/Civil Servant/Senior Civil Servant/Permanent Secretary|1
   university/lab|Lab Assistant/Research Scientist/Senior Scientist/Laboratory Director|1
   university/hall|Teaching Fellow/Lecturer/Professor/Dean of Faculty|1
   therapy_office|Trainee Psychologist/Psychologist/Senior Psychologist/Clinical Director|1
   vet|Veterinary Assistant/Veterinarian/Senior Veterinarian/Chief Veterinarian|1
   dentist|Dental Assistant/Dentist/Senior Dentist/Dental Practice Director|1
   observatory|Observatory Assistant/Astronomer/Senior Astronomer/Observatory Director|1
   aquarium|Junior Marine Biologist/Marine Biologist/Senior Marine Biologist/Aquarium Director|1
   courthouse|Law Clerk/Magistrate/Judge/Chief Justice|1
   airplane|Second Officer/First Officer/Airline Pilot/Chief Pilot|1
   office|Assistant Bookkeeper/Bookkeeper/Senior Bookkeeper/Finance Manager
   office|Office Clerk/Senior Office Clerk/Office Manager/Head of Administration
   store|Sales Trainee/Salesperson/Senior Salesperson/Sales Director
   office|Trainee Estate Agent/Estate Agent/Senior Estate Agent/Estate Agency Director
   call_center|Junior Dispatcher/Dispatcher/Senior Dispatcher/Head of Dispatch
   bank|Junior Bank Teller/Bank Teller/Loan Officer/Bank Manager
   courthouse|Junior Legal Secretary/Legal Secretary/Paralegal/Court Administrator
   library|Library Assistant/Librarian/Senior Librarian/Library Director`,
  `job_site|Apprentice Carpenter/Carpenter/Master Carpenter/Joinery Foreman
   job_site|Apprentice Electrician/Electrician/Master Electrician/Electrical Contractor
   mechanic|Apprentice Mechanic/Mechanic/Senior Mechanic/Garage Manager
   job_site|Apprentice Plumber/Plumber/Master Plumber/Plumbing Contractor
   factory|Apprentice Welder/Welder/Senior Welder/Welding Foreman
   farm|Farmhand/Farmer/Senior Farmer/Estate Farmer
   job_site|Hod Carrier/Bricklayer/Master Bricklayer/Site Foreman
   factory|Machine Operator/Machinist/Senior Machinist/Factory Foreman
   job_site|Apprentice Roofer/Roofer/Master Roofer/Roofing Contractor
   workshop|Apprentice Printer/Printer/Senior Printer/Print Works Manager
   warehouse|Warehouse Picker/Forklift Driver/Warehouse Supervisor/Warehouse Manager
   bakery|Baker's Apprentice/Baker/Master Baker/Bakery Director
   harbour|Deckhand/Fisherman/Boat Skipper/Harbour Master
   job_site|Crane Trainee/Crane Operator/Senior Crane Operator/Construction Manager
   workshop|Apprentice Upholsterer/Upholsterer/Master Upholsterer/Furniture Works Manager
   workshop|Apprentice Watchmaker/Watchmaker/Master Watchmaker/Clockworks Director
   garden_center|Nursery Hand/Gardener/Head Gardener/Garden Centre Manager
   forest|Forestry Worker/Forester/Senior Forester/Chief Forest Ranger
   gas_station|Pump Attendant/Truck Driver/Senior Truck Driver/Haulage Manager
   job_site|Apprentice Painter-Decorator/Painter-Decorator/Senior Painter-Decorator/Decorating Contractor
   train_station|Track Worker/Train Driver/Senior Train Driver/Railway Inspector
   job_site|Lift Trainee/Lift Technician/Senior Lift Technician/Lift Works Manager`,
  `studio|Junior Designer/Designer/Senior Designer/Creative Director
   studio|Photographer's Assistant/Photographer/Senior Photographer/Director of Photography
   concert|Session Musician/Musician/Lead Musician/Musical Director
   newsroom|Cub Reporter/Journalist/Senior Journalist/Editor-in-Chief
   studio|Junior Illustrator/Illustrator/Senior Illustrator/Head of Illustration
   theatre|Understudy/Actor/Leading Actor/Artistic Director
   office|Junior Copywriter/Copywriter/Senior Copywriter/Chief Copywriter
   theatre|Stagehand/Set Designer/Senior Set Designer/Head of Production Design
   newsroom|Assistant Editor/Editor/Senior Editor/Publishing Director
   pottery_studio|Studio Potter's Assistant/Potter/Master Potter/Ceramics Director
   dance_studio|Chorus Dancer/Dancer/Principal Dancer/Choreographer
   music_room|Music Tutor/Music Teacher/Senior Music Teacher/Conservatory Director
   newsroom|Weather Presenter/Radio Presenter/News Anchor/Head of Broadcasting
   studio|Runner/Camera Operator/Film Director/Executive Producer
   nightclub|Warm-up DJ/DJ/Resident DJ/Record Label Director
   museum|Gallery Assistant/Art Restorer/Curator/Gallery Director
   studio|Junior Animator/Animator/Senior Animator/Animation Director
   studio|Seamstress/Fashion Designer/Senior Fashion Designer/Fashion House Director
   office|Playtester/Game Designer/Senior Game Designer/Game Studio Director
   bookshop|Proofreader/Staff Writer/Novelist/Writer in Chief
   venue|Open-mic Comedian/Comedian/Headline Comedian/Comedy Club Director
   studio|Florist's Assistant/Florist/Senior Florist/Floral Design Director`,
].map((text, category) => text && text.split('\n').map(line => {
  const [work, titles, degree] = line.trim().split('|');
  return { category, work, titles: titles.split('/'), degree: !!degree };
}));
/** Every job title by category (index as in JOB_CATEGORIES): [{ title, work, tier }]. */
export const JOB_TITLES = CAREERS.map(c => (c || []).flatMap(j => j.titles.map((title, i) => ({ title, work: j.work, tier: i + 1 }))));

export const NAMES = { FEMALE, MALE, LAST };
class PersonName {
  constructor(first, last) { this.first = first; this.last = last; }
  toString() { return this.last ? `${this.first} ${this.last}` : this.first; }
}

/** A life that came from a worker: its names get their class back. */
export function revive(life) {
  for (const x of [life, ...life.people.values()]) if (x.name && typeof x.name === 'object') Object.setPrototypeOf(x.name, PersonName.prototype);
  return life;
}

// Lifespan in years by Gompertz inverse-CDF, conditional on being alive at age `from`.
function sampleDeathAge(rng, from) {
  const frailty = 1.5 - rng();                         // hazard multiplier 0.5–1.5
  const u = 0.0005 + rng() * 0.999;
  const a = 1.6e-5 * frailty, b = 0.1;
  const x = Math.max(0, from);
  const t = Math.log(Math.exp(b * x) - (Math.log(1 - u) * b) / a) / b;
  return Math.min(Math.max(t, x + 0.02), 109);
}

// ─── PUBLIC CATALOGS ──────────────────────────────────────────────────────────

export const HOBBIES = ['', 'painting', 'guitar', 'gardening', 'running', 'reading', 'chess',
  'fishing', 'photography', 'cooking', 'woodwork', 'gaming', 'dancing',
  'cycling', 'swimming', 'climbing', 'skiing', 'yoga', 'football', 'tennis', 'surfing', 'hiking', 'birdwatching', 'astronomy', 'beekeeping',
  'pottery', 'knitting', 'sewing', 'model_trains', 'baking', 'piano', 'singing', 'theatre', 'writing', 'collecting', 'magic', 'motorbikes'];

// name, family, icon | ages | wealth wanted | physical | mind the climate | body +fitness | who likes it: O C E A N, and i for introverts
const HOBBY = [null,
  ['Painting', 'art', '🎨', 4, 100, 0, 0, '', 0, 'Oi'], ['Guitar', 'stage', '🎸', 7, 90, 0, 0, '', 0, 'OE'], ['Gardening', 'nature', '🪴', 25, 92, 0, 0, '', 4, 'CA'],
  ['Running', 'sport', '👟', 13, 68, 0, 1, '', 17, 'C'], ['Reading', 'mind', '📚', 6, 100, 0, 0, '', 0, 'Oi'], ['Chess', 'mind', '♟️', 6, 100, 0, 0, '', 0, 'Ci'],
  ['Fishing', 'nature', '🎣', 8, 86, 0, 0, 'wet', 1, 'i'], ['Photography', 'art', '📷', 10, 90, 15, 0, '', 1, 'O'], ['Cooking', 'craft', '🍳', 12, 88, 0, 0, '', 0, 'A'],
  ['Woodwork', 'craft', '🪚', 14, 85, 10, 0, '', 2, 'C'], ['Gaming', 'mind', '🎮', 7, 62, 0, 0, '', 0, 'iN'], ['Dancing', 'stage', '💃', 5, 75, 0, 1, '', 10, 'E'],
  ['Cycling', 'sport', '🚴', 8, 74, 10, 1, '', 15, 'C'], ['Swimming', 'sport', '🏊', 6, 88, 0, 1, '', 13, ''], ['Climbing', 'sport', '🧗', 12, 58, 10, 1, '', 16, 'O'],
  ['Skiing', 'sport', '⛷️', 7, 66, 38, 1, 'cold', 11, 'E'], ['Yoga', 'sport', '🧘', 16, 90, 0, 0, '', 9, 'OAN'], ['Football', 'sport', '⚽', 5, 42, 0, 1, '', 14, 'E'],
  ['Tennis', 'sport', '🎾', 8, 70, 22, 1, '', 12, 'CE'], ['Surfing', 'sport', '🏄', 11, 52, 0, 1, 'warm', 14, 'O'], ['Hiking', 'nature', '🥾', 14, 78, 0, 1, '', 12, 'Oi'],
  ['Birdwatching', 'nature', '🐦', 9, 95, 0, 0, '', 3, 'i'], ['Astronomy', 'mind', '🔭', 9, 90, 12, 0, '', 0, 'Oi'], ['Beekeeping', 'nature', '🐝', 32, 80, 15, 0, 'bees', 3, 'C'],
  ['Pottery', 'art', '🏺', 14, 90, 8, 0, '', 1, 'O'], ['Knitting', 'craft', '🧶', 9, 100, 0, 0, '', 0, 'CAi'], ['Sewing', 'craft', '🧵', 11, 92, 0, 0, '', 0, 'C'],
  ['Model Trains', 'craft', '🚂', 8, 95, 15, 0, '', 0, 'Ci'], ['Baking', 'craft', '🥐', 9, 92, 0, 0, '', 0, 'A'], ['Piano', 'stage', '🎹', 6, 95, 22, 0, '', 0, 'OC'],
  ['Singing', 'stage', '🎤', 5, 92, 0, 0, '', 1, 'E'], ['Theatre', 'stage', '🎭', 8, 85, 0, 0, '', 1, 'EO'], ['Writing', 'art', '✍️', 10, 100, 0, 0, '', 0, 'ONi'],
  ['Collecting', 'mind', '📮', 7, 100, 0, 0, '', 0, 'Ci'], ['Magic', 'stage', '🪄', 7, 80, 0, 0, '', 0, 'E'], ['Motorbikes', 'craft', '🏍️', 18, 68, 25, 1, '', 1, 'O'],
].map((h, i) => h && { id: HOBBIES[i], name: h[0], family: h[1], icon: h[2], from: h[3], to: h[4], cost: h[5], physical: !!h[6], climate: h[7], fit: h[8], likes: h[9] });

/** Same index as HOBBIES; 0 = null. */
export const HOBBY_INFO = HOBBY.map(h => h && Object.freeze({ id: h.id, name: h.name, family: h.family, icon: h.icon }));

// Weather that the model needs without asking for single days: winter gloom, heat, snow; `hot` = °C that count as a heatwave here.
const CLIMATE = {
  temperate: { gloom: 2.5, heat: 0.6, snow: 1, hot: 30 }, maritime: { gloom: 3, heat: 0.3, snow: 0.35, hot: 25 }, mediterranean: { gloom: 0.8, heat: 1.1, snow: 0.05, hot: 32 },
  continental: { gloom: 3, heat: 1, snow: 2, hot: 31 }, nordic: { gloom: 5.5, heat: 0.3, snow: 2.6, hot: 24 }, desert: { gloom: 0, heat: 1.8, snow: 0.02, hot: 38 }, tropical: { gloom: 0.3, heat: 1, snow: 0.02, hot: 33 },
};
const COUNTRIES = ('Portugal|Japan|Iceland|Morocco|Peru|Greece|Norway|Vietnam|Kenya|Italy|Mexico|Scotland|India|Canada|Turkey|Spain|New Zealand|Egypt|Austria|Brazil|Ireland|Thailand|Croatia|' +
  'South Africa|France|Chile|Finland|Georgia|Cuba|Indonesia|Germany|Jordan|Argentina|South Korea|Denmark|Tanzania|Poland|Sri Lanka|Australia|Senegal|Switzerland|Nepal|Malta|Colombia').split('|');
const PEAKS = 'Mount Verity|Old Baldy|The Needle|Sleeping Aunt|Mount Pardon|Grey Tooth|The Ladder|Two Sisters|Mount Applause|Cold Shoulder|The Anvil|Little Everest'.split('|');
const LANGUAGES = 'Italian|Japanese|Spanish|Portuguese|French|Arabic|Swahili|Finnish|Korean|Greek|Welsh|Turkish|Hindi|Polish|Esperanto|sign language'.split('|');
const CLASSES = ['a language', 'pottery', 'bookkeeping', 'astronomy', 'tango', 'car repair', 'poetry', 'first aid', 'upholstery', 'philosophy'];
const DISHES = ('Lasagne|Mushroom Risotto|Chicken Curry|Fish Pie|Ratatouille|Dumplings|Shakshuka|Beef Stew|Pad Thai|Paella|Moussaka|Onion Tart|Ramen|Goulash|Jollof Rice|Tagine|Borscht|Pierogi').split('|');
const COLLECTIONS = ['stamps', 'snow globes', 'matchboxes', 'beetles', 'postcards', 'vintage radios', 'teaspoons', 'maps', 'buttons', 'lighthouse figurines'];
const has = (s, h) => s.hobby === h || s.hobby2 === h;
const skillIn = (s, h) => (s.hobby === h ? s.hobbySkill : s.hobby2 === h ? s.skill2 : 0);
const done = (s, id, n = 1) => s.count[ID[id]] >= n;

// What a life can be about: id, name, icon, [from, to] = ages at which it is set, weight, reached when, hazards it raises, given up after this age.
const GOAL = (id, name, icon, ages, want, reached, boost = {}, until = 200) => ({ id, name, icon, ages, want, reached, boost, until });
const GOALS = [
  GOAL('see_world', 'See seven countries', '🗺️', [8, 60], (s, t) => (0.1 + t.openness * 1.4) * (s.wealthLevel > 30 ? 1 : 0.4), s => s.countriesVisited >= 7, { vacation_abroad: 2.6, study_abroad: 3, cruise: 2 }),
  GOAL('write_book', 'Write a book', '📖', [9, 62], (s, t) => 0.15 + s.talent * 0.7 + (has(s, 33) || has(s, 5) ? 1 : 0), s => done(s, 'publish_book'), { publish_book: 9 }),
  GOAL('run_marathon', 'Run a marathon', '🏃', [14, 48], (s, t) => (s.fitness > 50 ? 0.4 + t.conscientiousness * 0.7 : 0.1), s => done(s, 'marathon'), { marathon: 22 }, 68),
  GOAL('own_home', 'Own a house with a door that sticks', '🏡', [18, 45], s => (s.housing < 3 ? 1.3 : 0), s => s.housing === 3 || s.housing === 4, { buy_home: 1.6 }),
  GOAL('big_family', 'Have a big family', '👨‍👩‍👧', [10, 30], (s, t) => (s.desiredKids > 2 ? 0.5 + t.agreeableness : 0), s => s.numChildren >= 3, { subsequent_child: 1.2 }, 48),
  GOAL('find_love', 'Marry for love', '💒', [12, 40], (s, t) => (s.married || s.solo ? 0 : 0.5 + t.agreeableness * 0.6), s => s.married, { meet_partner: 1.15, blind_date: 2 }),
  GOAL('get_dog', 'Have a dog of their own', '🐕', [6, 14], s => (s.pet ? 0 : 1.1), s => s.pet === 1, { adopt_pet: 2.2 }),
  GOAL('degree', 'Go to university and finish it', '🎓', [8, 17], (s, t) => t.ambition * 1.2, s => s.eduStage === 6, {}, 34),
  GOAL('to_the_top', 'Run the whole place', '🏢', [16, 42], (s, t) => t.ambition * 1.1, s => s.jobTier >= 4 && s.employed, { promotion: 1.25 }, 64),
  GOAL('own_business', 'Be their own boss', '🏪', [16, 48], (s, t) => t.ambition * 0.8, s => done(s, 'start_business'), { start_business: 7 }, 62),
  GOAL('mastery', 'Get really good at one thing', '🎯', [9, 66], (s, t) => (s.hobby ? 0.6 + t.conscientiousness * 0.7 : 0.1), s => s.hobbySkill >= 72, { new_hobby: 0.6 }),
  GOAL('play_music', 'Learn to play an instrument', '🎹', [7, 66], s => (has(s, 2) || has(s, 30) ? 0 : 0.6 + s.talent * 0.6), s => skillIn(s, 2) >= 35 || skillIn(s, 30) >= 35, { learn_instrument: 6 }),
  GOAL('no_worries', 'Never worry about money again', '💰', [18, 50], (s, t) => (s.wealthLevel < 40 ? 0.8 : 0.1), s => s.leftNest && s.wealthLevel >= 50, { financial_hardship: 0.8 }),
  GOAL('summit', 'Stand on a real summit', '🏔️', [10, 52], (s, t) => (s.disabled ? 0 : 0.2 + t.openness * 0.7), s => done(s, 'summit_reached'), { summit_reached: 9 }, 72),
  GOAL('northern_lights', 'See the northern lights', '🌌', [8, 72], (s, t) => 0.2 + t.openness * 0.6, s => done(s, 'northern_lights'), { northern_lights: 9 }),
  GOAL('many_friends', 'Never eat lunch alone', '🤝', [7, 35], (s, t) => (s.friendCount < 6 ? 0.4 + t.extraversion * 0.4 : 0), s => s.friendCount >= 12, { gain_friend: 1.25 }),
  GOAL('give_back', 'Do some good in this town', '🧡', [20, 74], (s, t) => t.agreeableness * 1.1, s => s.count[ID.volunteer_work] >= 8, { volunteer_work: 1.9, blood_donation: 2 }),
  GOAL('exhibit', 'Hang something on a white wall', '🎨', [12, 70], s => (has(s, 1) || has(s, 8) || has(s, 25) ? 1.5 : 0.05), s => done(s, 'art_exhibit'), { art_exhibit: 4 }),
  GOAL('make_record', 'Make a record', '💿', [12, 50], s => (has(s, 2) || has(s, 30) || has(s, 31) ? 1.4 : 0.05), s => done(s, 'record_release'), { record_release: 6 }),
  GOAL('language', 'Speak another language', '🗣️', [12, 72], (s, t) => 0.3 + t.openness * 0.7, s => done(s, 'language_learned'), { language_learned: 6, night_class: 2.5 }),
  GOAL('get_fit', 'Get into shape, this time really', '💪', [26, 62], s => (s.fitness < 50 ? 1.1 : 0), s => s.fitness >= 56, {}),
  GOAL('garden', 'Win a prize for a vegetable', '🥕', [30, 74], s => (has(s, 3) ? 1.6 : 0.05), s => done(s, 'garden_prize'), { garden_prize: 5 }),
  GOAL('cook_well', 'Cook without a recipe', '🍲', [16, 70], (s, t) => (s.cooking < 38 ? 0.6 : 0.1), s => s.cooking >= 47, { learn_to_cook: 6 }),
  GOAL('debt_free', 'Pay back every last coin', '🧾', [20, 55], s => (s.debtLevel > 20 ? 1.6 : 0), s => s.debtLevel < 6, {}),
  GOAL('be_famous', 'Be known by strangers', '🌟', [8, 30], (s, t) => t.extraversion * 0.35 + s.talent * 0.25, s => s.fame >= 24, { viral_moment: 3, award: 1.5 }, 55),
  GOAL('old_friend', 'Find an old friend again', '☎️', [34, 78], s => (s.lostFriends.length > 4 ? 0.9 : 0), s => done(s, 'rekindled_friendship', s.goalBase.old_friend + 1), { rekindled_friendship: 3 }),
  GOAL('memoir', 'Write it all down', '📔', [58, 80], (s, t) => 0.8 + t.openness * 0.5, s => done(s, 'memoir'), { memoir: 9 }),
  GOAL('sea', 'Learn to swim', '🏊', [5, 40], s => (done(s, 'learn_swim') ? 0 : 1), s => done(s, 'learn_swim'), { learn_swim: 4 }),
  GOAL('collection', 'Complete the collection', '📮', [9, 70], s => (has(s, 34) ? 2 : 0.05), s => done(s, 'collection_complete'), { collection_complete: 4 }),
  GOAL('grandmaster', 'Win a chess tournament', '♟️', [9, 66], s => (has(s, 6) ? 1.6 : 0.02), s => s.chessWins > 0, { chess_tournament: 2.5 }),
  GOAL('road', 'Drive until the road ends', '🛣️', [17, 66], (s, t) => 0.2 + t.openness * 0.5, s => done(s, 'road_trip', s.goalBase.road + 3), { road_trip: 2.6 }),
  GOAL('hold_family', 'Keep the family together', '🫂', [32, 72], (s, t) => (s.kin > 1 && s.familyBond < 62 ? 0.3 + t.agreeableness * 0.9 : 0), s => s.familyBond >= 70, { family_reunion: 2.2 }),
];

// [id, name, trait that makes it likelier]
const QUIRKS = `hums|Hums while thinking|E
counts_stairs|Counts stairs|N
talks_to_plants|Talks to plants|A
always_early|Arrives ten minutes early|C
always_late|Is always eleven minutes late|c
cold_coffee|Forgets every cup until it is cold|c
odd_socks|Wears odd socks on purpose|O
names_objects|Gives names to household objects|O
lists|Writes lists of lists|C
sugar_packets|Keeps sugar packets from every cafe|C
window_seat|Must have the window seat|O
sneezes_twice|Always sneezes twice
whistles|Whistles, badly|E
lucky_coin|Carries a lucky coin|N
saves_string|Saves string, boxes and jars|C
bad_puns|Cannot resist a pun|E
last_page|Reads the last page first|o
same_lunch|Has the same lunch every day|o
waves_at_trains|Waves at trains|A
checks_stove|Checks the stove three times|N
collects_pebbles|Has a pebble in every pocket|O
sings_wrong_words|Sings the wrong words with confidence|E
hates_phone|Lets the phone ring|e
birthday_memory|Never forgets a birthday|A
loses_keys|Loses the keys on Tuesdays|c
greets_dogs|Greets the dog before the owner|A
sleeps_diagonal|Sleeps diagonally
apologises|Apologises to furniture|A
looks_up|Looks at the sky a little too long|O
looks_into_lens|Sometimes looks straight into the lens|O
no_umbrella|Refuses umbrellas on principle|n
old_radio|Trusts only one old radio|o
weather_talk|Has a theory about the weather|O
picks_lint|Picks lint off strangers|C
midnight_snack|Eats cheese at midnight|c
shoelaces|Ties shoelaces the slow way
corner_table|Always takes the corner table|e
hums_at_fridge|Stands in front of the open fridge|c
tells_same_story|Tells the same three stories|E
keeps_tickets|Keeps every ticket|C`.split('\n').map(l => { const [id, name, trait] = l.split('|'); return { id, name, trait }; });
const BIG5 = { O: 'openness', C: 'conscientiousness', E: 'extraversion', A: 'agreeableness', N: 'neuroticism' };
/** 0..1: how well traits fit a string such as 'OCi': capital = high, small = low (i = introverted). */
function liking(t, letters) {
  let sum = 0;
  for (const c of letters) sum += c === 'i' ? t.introversion : BIG5[c] ? t[BIG5[c]] : 1 - t[BIG5[c.toUpperCase()]];
  return letters ? sum / letters.length : 0.5;
}

export const JOB_CATEGORIES = ['', 'service', 'professional', 'trade', 'creative'];
export const HOUSING = ['with parents', 'dorm', 'rental', 'small house', 'big house', 'care home'];

// [name, category, icon, tone -2..2, headline]. {name} {age} always resolve; {person} is used
// only by events that always carry a personId.
const INFO = {
  // birth and childhood
  birth:                 ['Birth', 'family', '👶', 2, 'And we are live: {name} is born'],
  first_word:            ['First Word', 'childhood', '💬', 1, '{name} says a first word, and the nation leans in'],
  first_steps:           ['First Steps', 'childhood', '👣', 2, '{name} lets go of the sofa and walks'],
  sibling_born:          ['New Sibling', 'family', '🍼', 1, 'A new cast member: {person} joins the family'],
  kindergarten_start:    ['Kindergarten', 'school', '🧸', 1, '{name} starts kindergarten'],
  first_day_school:      ['First Day of School', 'school', '🎒', 1, '{name} walks into school with a bag as big as a door'],
  middle_school_start:   ['Secondary School', 'school', '📓', 0, 'New corridors, new faces: {name} starts secondary school'],
  lost_tooth:            ['Lost Tooth', 'childhood', '🦷', 1, '{name} loses a tooth and gains a coin'],
  learn_bike:            ['Learned to Ride', 'childhood', '🚲', 2, 'No hands on the saddle: {name} rides a bike'],
  imaginary_friend:      ['Imaginary Friend', 'childhood', '👻', 1, '{name} sets a second place at the table for nobody'],
  bully_encounter:       ['Bullied', 'childhood', '😣', -1, 'A hard day in the playground for {name}'],
  school_play:           ['School Play', 'school', '🎭', 1, '{name} takes the stage in the school play'],
  science_fair:          ['Science Fair', 'school', '🔬', 1, "{name}'s volcano erupts on schedule"],
  sports_win:            ['Sports Win', 'school', '🏆', 2, '{name} brings home a trophy'],
  first_crush:           ['First Crush', 'love', '💗', 1, '{name} suddenly cares about combing hair'],
  first_kiss:            ['First Kiss', 'love', '💋', 2, 'Camera 12 looks away: a first kiss for {name}'],
  first_heartbreak:      ['First Heartbreak', 'love', '🩹', -1, '{name} learns what all the songs are about'],
  prom:                  ['Prom Night', 'school', '🪩', 1, '{name} goes to prom'],
  drivers_license:       ["Driver's License", 'growth', '🚗', 1, '{name} passes the driving test'],
  exam_failure:          ['Failed Exam', 'school', '📉', -1, 'Red ink: {name} fails an exam'],
  scholarship:           ['Scholarship', 'school', '🎖️', 2, '{name} wins a scholarship'],
  graduation_party:      ['Graduation', 'school', '🎓', 2, 'Caps in the air: {name} graduates'],
  gap_year:              ['Gap Year', 'growth', '🎒', 1, '{name} takes a year to see what else there is'],
  college_enrollment:    ['College Begins', 'school', '🏛️', 1, '{name} starts college'],
  college_dropout:       ['Left College', 'school', '🚪', -1, '{name} walks out of college for good'],
  study_abroad:          ['Study Abroad', 'school', '🌍', 1, '{name} spends a term abroad'],
  // love and family
  meet_partner:          ['New Romance', 'love', '💞', 2, '{name} meets {person}'],
  breakup:               ['Breakup', 'love', '🩹', -1, '{name} and {person} part ways'],
  engagement:            ['Engagement', 'love', '💍', 2, '{name} and {person} are engaged'],
  marry:                 ['Wedding', 'love', '💒', 2, '{name} marries {person}'],
  wedding_anniversary:   ['Anniversary', 'love', '🥂', 1, '{name} and {person} raise a glass to the years'],
  affair:                ['Affair', 'love', '🤫', -2, 'A secret surfaces between {name} and {person}'],
  reconciliation:        ['Reconciliation', 'love', '🕊️', 1, '{name} and {person} decide to try again'],
  divorce:               ['Divorce', 'love', '💔', -2, '{name} and {person} divorce'],
  partner_death:         ['Loss of a Partner', 'love', '🖤', -2, '{name} loses {person}'],
  workplace_romance:     ['Workplace Romance', 'love', '💌', 1, '{name} and {person} linger by the coffee machine'],
  first_child:           ['First Child', 'family', '👶', 2, 'Ratings soar: {name} becomes a parent to {person}'],
  subsequent_child:      ['Another Child', 'family', '🍼', 2, '{person} is born, and the house gets louder'],
  pregnancy_loss:        ['Pregnancy Loss', 'family', '🕯️', -2, 'A quiet episode: {name} mourns someone never met'],
  child_graduates:       ['Child Graduates', 'family', '🎓', 2, '{name} cries at the graduation of {person}'],
  child_leaves_home:     ['Child Leaves Home', 'family', '📦', -1, '{person} moves out, and a room goes quiet'],
  grandchild_born:       ['Grandchild Born', 'family', '👶', 2, '{name} meets {person}, a new grandchild'],
  family_member_death:   ['Death in the Family', 'family', '🥀', -2, '{name} says goodbye to {person}'],
  family_reunion:        ['Family Reunion', 'family', '🍲', 1, 'Too many chairs, one table: a family reunion'],
  adopt_pet:             ['New Pet', 'family', '🐾', 2, '{name} brings home {person}'],
  pet_death:             ['Loss of a Pet', 'family', '🐾', -2, '{name} buries {person} under a tree'],
  // social
  gain_friend:           ['New Friendship', 'social', '🤝', 1, '{name} makes a friend: {person}'],
  lose_friend:           ['Lost Friendship', 'social', '🍂', -1, '{name} and {person} lose touch'],
  friend_death:          ['Death of a Friend', 'social', '🥀', -2, '{name} says goodbye to {person}'],
  rekindled_friendship:  ['Rekindled Friendship', 'social', '☎️', 2, '{name} and {person} pick up where they left off'],
  school_reunion:        ['School Reunion', 'social', '🏫', 1, '{name} reads name tags at the school reunion'],
  move_city:             ['Moved City', 'home', '🚚', 0, '{name} moves to a new town and a new set'],
  // home and money
  first_apartment:       ['First Apartment', 'home', '🔑', 2, '{name} gets a first key of their own'],
  buy_home:              ['Bought a Home', 'home', '🏡', 2, '{name} buys a home'],
  sell_home:             ['Sold the Home', 'home', '🪧', 0, '{name} hands over the keys'],
  buy_car:               ['Bought a Car', 'home', '🚙', 1, '{name} drives a new car once around the block'],
  bankruptcy:            ['Bankruptcy', 'money', '🧾', -2, '{name} files for bankruptcy'],
  financial_windfall:    ['Windfall', 'money', '💰', 1, 'Unexpected money finds {name}'],
  financial_hardship:    ['Hard Times', 'money', '🪙', -1, 'Money is short this month for {name}'],
  lottery_win:           ['Lottery Win', 'money', '🎰', 2, 'Six numbers out of six: {name} wins the lottery'],
  inheritance:           ['Inheritance', 'money', '📜', 0, 'A letter from a lawyer: {name} inherits'],
  stock_crash:           ['Market Crash', 'money', '📉', -1, "The market falls, and {name}'s savings with it"],
  scam_victim:           ['Scammed', 'money', '🎣', -1, '{name} trusts the wrong voice on the phone'],
  tax_audit:             ['Tax Audit', 'money', '🗂️', -1, '{name} spends a day with old receipts'],
  // career
  first_job:             ['First Job', 'career', '🧑‍💼', 1, '{name} clocks in for the very first time'],
  new_job:               ['New Job', 'career', '💼', 1, '{name} starts a new job'],
  job_loss:              ['Job Loss', 'career', '📦', -2, '{name} carries a cardboard box to the car'],
  promotion:             ['Promotion', 'career', '📈', 1, '{name} is promoted'],
  career_change:         ['Career Change', 'career', '🔀', 0, '{name} starts over in a new line of work'],
  burnout:               ['Burnout', 'career', '🪫', -2, '{name} stares at the screen until it goes dark'],
  sabbatical:            ['Sabbatical', 'career', '🌅', 1, '{name} takes a long breath away from work'],
  award:                 ['Award', 'career', '🏅', 2, '{name} accepts an award'],
  big_project:           ['Big Project', 'career', '📐', 1, '{name} takes on the project of a career'],
  start_business:        ['Started a Business', 'career', '🏪', 1, '{name} opens for business'],
  business_success:      ['Business Success', 'career', '🚀', 2, "{name}'s business takes off"],
  business_failure:      ['Business Failure', 'career', '🔒', -2, '{name} turns the sign to CLOSED'],
  fired_scandal:         ['Fired in Scandal', 'career', '📰', -2, 'Scandal: {name} is escorted from the building'],
  union_strike:          ['Strike', 'career', '✊', 0, '{name} joins the picket line'],
  retirement_party:      ['Retirement', 'career', '🎉', 1, 'Cake and a clock: {name} retires'],
  // leisure and growth
  volunteer_work:        ['Volunteering', 'growth', '🧡', 1, '{name} gives a day away for free'],
  volunteer_award:       ['Volunteer Award', 'growth', '🎗️', 2, 'The town thanks {name}'],
  vacation_beach:        ['Beach Vacation', 'leisure', '🏖️', 1, '{name} goes to the sea'],
  vacation_mountains:    ['Mountain Vacation', 'leisure', '🏔️', 1, '{name} goes up a mountain'],
  vacation_abroad:       ['Trip Abroad', 'leisure', '✈️', 2, '{name} flies further than the show expected'],
  concert:               ['Concert', 'leisure', '🎶', 1, '{name} sings along, off key'],
  festival:              ['Festival', 'leisure', '🎪', 1, 'Mud, music and lanterns: {name} at the festival'],
  museum_visit:          ['Museum Visit', 'leisure', '🖼️', 1, '{name} looks at a painting for a long time'],
  sports_match:          ['Match Day', 'leisure', '🏟️', 1, '{name} shouts at a referee'],
  marathon:              ['Marathon', 'leisure', '🏃', 2, '{name} runs a marathon'],
  learn_instrument:      ['Learned an Instrument', 'growth', '🎸', 1, 'Three chords in, {name} is a musician'],
  new_hobby:             ['New Hobby', 'growth', '🧩', 1, '{name} takes up a new hobby'],
  publish_book:          ['Published a Book', 'growth', '📖', 2, '{name} sees their name on a spine'],
  art_exhibit:           ['Art Exhibit', 'growth', '🎨', 2, '{name} hangs work on a white wall'],
  viral_moment:          ['Viral Moment', 'growth', '📱', 1, 'Everyone is watching {name}. More than usual'],
  midlife_crisis:        ['Midlife Crisis', 'growth', '🏍️', -1, '{name} looks at motorcycles'],
  spiritual_awakening:   ['Spiritual Awakening', 'growth', '🕯️', 1, '{name} looks up, and does not look away'],
  lifelong_dream:        ['Lifelong Dream', 'growth', '🌠', 2, '{name} finally does it'],
  // health
  illness_acute:         ['Illness', 'health', '🤒', -1, '{name} is in bed with a fever'],
  illness_recovery:      ['Recovery', 'health', '🌤️', 1, '{name} is back on their feet'],
  injury_minor:          ['Minor Injury', 'health', '🩹', -1, 'A plaster and some sympathy for {name}'],
  injury_serious:        ['Serious Injury', 'health', '🦴', -2, '{name} is badly hurt'],
  health_recovery_boost: ['Feeling Better', 'health', '💪', 1, '{name} wakes up feeling strong again'],
  chronic_disease_onset: ['Chronic Disease', 'health', '💊', -2, '{name} gets a diagnosis that stays'],
  surgery:               ['Surgery', 'health', '🏥', -1, '{name} counts backwards from ten'],
  cancer_diagnosis:      ['Cancer Diagnosis', 'health', '🎗️', -2, 'The doctor closes the door before telling {name}'],
  cancer_remission:      ['Remission', 'health', '🌈', 2, '{name} rings the bell on the ward'],
  heart_attack:          ['Heart Attack', 'health', '🫀', -2, '{name} is rushed to hospital'],
  stroke:                ['Stroke', 'health', '🧠', -2, '{name} suffers a stroke'],
  dementia_onset:        ['Dementia', 'health', '🌫️', -2, '{name} forgets the name of the street'],
  depression_episode:    ['Depression', 'health', '🌧️', -2, 'The colours go out of the show for {name}'],
  therapy:               ['Therapy', 'health', '🛋️', 1, '{name} starts talking to someone'],
  addiction_onset:       ['Addiction', 'health', '🍾', -2, 'One becomes many for {name}'],
  addiction_recovery:    ['Sober', 'health', '🌱', 2, '{name} counts the first clean month'],
  move_care_home:        ['Moved to Care Home', 'home', '🛏️', -1, '{name} moves into a care home'],
  // trouble
  serious_accident:      ['Serious Accident', 'disaster', '🚑', -2, 'Sirens on the main set: {name} is in an accident'],
  car_crash:             ['Car Crash', 'disaster', '💥', -2, '{name} is in a car crash'],
  house_fire:            ['House Fire', 'disaster', '🔥', -2, "Fire at {name}'s house"],
  natural_disaster:      ['Natural Disaster', 'disaster', '🌪️', -2, 'The sky machine overdoes it: disaster hits town'],
  power_outage:          ['Power Outage', 'disaster', '🕯️', 0, 'The whole street goes dark, and {name} finds candles'],
  burglary:              ['Burglary', 'trouble', '🔦', -2, '{name} comes home to an open door'],
  lawsuit:               ['Lawsuit', 'trouble', '⚖️', -1, '{name} is served papers'],
  jury_duty:             ['Jury Duty', 'trouble', '🧑‍⚖️', 0, '{name} is asked to judge someone else for once'],
  arrested:              ['Arrested', 'trouble', '🚓', -2, '{name} is arrested'],
  // season 2: growing up
  first_haircut:         ['First Haircut', 'childhood', '✂️', 1, '{name} sits very still for a first haircut. Mostly'],
  learn_swim:            ['Learned to Swim', 'childhood', '🏊', 2, '{name} lets go of the edge and swims'],
  treehouse:             ['Treehouse', 'childhood', '🌳', 1, 'Planks, nails and a password: {name} has a treehouse'],
  lemonade_stand:        ['Lemonade Stand', 'childhood', '🍋', 1, '{name} opens a lemonade stand. Margins are thin'],
  sleepover:             ['Sleepover', 'childhood', '🍿', 1, 'Nobody sleeps at the sleepover: {name} and {person} whisper until three'],
  chickenpox:            ['Chickenpox', 'health', '🔴', -1, '{name} joins up the dots: chickenpox'],
  broken_bone:           ['Broken Bone', 'health', '🩼', -1, '{name} gets a cast, and everybody signs it'],
  summer_camp:           ['Summer Camp', 'childhood', '🏕️', 1, '{name} writes home from summer camp: send socks'],
  school_trip:           ['School Trip', 'school', '🚌', 1, 'Two by two onto the bus: {name} goes on a school trip'],
  spelling_bee:          ['Spelling Bee', 'school', '🔤', 1, 'R, H, Y, T, H, M: {name} at the spelling bee'],
  first_phone:           ['First Phone', 'childhood', '📱', 1, '{name} gets a first phone and is not seen for a week'],
  got_glasses:           ['Glasses', 'health', '👓', 0, '{name} gets glasses and learns that trees have leaves'],
  braces:                ['Braces', 'health', '😬', -1, '{name} smiles with the mouth closed: braces'],
  detention:             ['Detention', 'school', '🪑', -1, '{name} watches the clock in detention'],
  first_snow:            ['First Snow', 'childhood', '⛄', 2, 'The snow machine is switched on for {name}, who has never seen snow'],
  learn_to_cook:         ['Learned to Cook', 'growth', '🍳', 1, '{name} cooks a proper dinner, and the smoke alarm stays quiet'],
  all_nighter:           ['All-nighter', 'school', '🌃', 0, '{name} sees the sun come up over an essay'],
  student_protest:       ['Student Protest', 'growth', '📢', 1, '{name} paints a slogan on a bedsheet'],
  internship:            ['Internship', 'career', '🗃️', 1, '{name} learns how the copier works'],
  roommate_trouble:      ['Roommate Trouble', 'home', '🧦', -1, 'Whose cheese was it? {name} and the roommate stop talking'],
  // season 2: love, family, friends
  blind_date:            ['Blind Date', 'love', '🌹', 0, '{name} waits at a table for two'],
  move_in_together:      ['Moved in Together', 'love', '🗝️', 2, 'One lease, two toasters: {name} and {person} move in together'],
  ran_into_ex:           ['Ran into an Ex', 'love', '😳', 0, '{name} studies a shelf of soup to avoid {person}'],
  surprise_party:        ['Surprise Party', 'social', '🎈', 2, 'Everyone jumps out from behind the sofa at {name}'],
  wedding_guest:         ['Wedding Guest', 'social', '💐', 1, '{name} dances at the wedding of someone else'],
  housewarming:          ['Housewarming', 'home', '🎊', 1, '{name} owns four chairs and invites eleven people'],
  new_neighbour:         ['New Neighbour', 'social', '👋', 1, 'A new extra moves in next door, and {name} brings a cake'],
  neighbour_feud:        ['Neighbour Feud', 'trouble', '🪓', -1, 'It began with a hedge: {name} against next door'],
  favourite_cafe_closes: ['Favourite Cafe Closes', 'social', '☕', -1, "A note on the door of {name}'s favourite cafe"],
  child_first_day_school: ["Child's First School Day", 'family', '🎒', 1, '{name} waves until {person} is out of shot'],
  child_sick:            ['Sick Child', 'family', '🌡️', -1, '{name} sits up all night with {person}'],
  child_in_trouble:      ['Child in Trouble', 'family', '📞', -1, 'The school would like a word with {name} about {person}'],
  child_wedding:         ["Child's Wedding", 'family', '👰', 2, '{name} rehearses the speech for the wedding of {person}'],
  parent_moves_in:       ['Parent Moves In', 'family', '🧳', 0, '{person} moves in with {name}, bringing a lamp nobody likes'],
  grandchild_visit:      ['Grandchild Visits', 'family', '🍪', 1, '{person} comes to stay, and {name} finds the good biscuits'],
  lost_pet:              ['Lost Pet', 'family', '🔎', -1, '{person} is missing. {name} tapes posters to every lamp post'],
  pet_found:             ['Pet Found', 'family', '🎀', 2, '{person} comes home to {name}, unimpressed by the fuss'],
  // season 2: work and money
  job_interview:         ['Job Interview', 'career', '👔', 0, '{name} names a weakness that is secretly a strength'],
  remote_work:           ['Works from Home', 'career', '💻', 1, '{name} attends a meeting in half a suit'],
  pay_cut:               ['Pay Cut', 'career', '🔻', -1, 'Times are hard upstairs, so {name} earns less'],
  coworker_farewell:     ["Colleague's Farewell", 'career', '🍰', 0, '{name} signs the card for {person}'],
  patent:                ['Patent', 'career', '📝', 2, '{name} invents something, and has the paper to prove it'],
  keynote:               ['Keynote', 'career', '🎙️', 1, '{name} speaks to four hundred lanyards'],
  mentor_someone:        ['Became a Mentor', 'career', '🧑‍🏫', 1, '{name} hears their own advice and finds it good'],
  found_money:           ['Found Money', 'money', '💵', 1, 'A banknote in a winter coat: {name} is rich until lunch'],
  lost_wallet:           ['Lost Wallet', 'trouble', '👛', -1, '{name} pats every pocket twice'],
  // season 2: home, trips and leisure
  home_renovation:       ['Renovation', 'home', '🧱', 0, 'Three weeks, said the builder. {name} still washes up in the bath'],
  car_breakdown:         ['Breakdown', 'trouble', '🛠️', -1, '{name} opens the bonnet and looks at it wisely'],
  road_trip:             ['Road Trip', 'leisure', '🛣️', 1, 'Windows down: {name} drives until the scenery repeats'],
  camping_disaster:      ['Camping Disaster', 'leisure', '⛺', -1, 'The tent floats, {name} does not laugh yet'],
  cruise:                ['Cruise', 'leisure', '🛳️', 1, '{name} goes to sea with nine restaurants'],
  ski_trip:              ['Ski Trip', 'leisure', '⛷️', 1, '{name} goes down a mountain, partly on skis'],
  tattoo:                ['Tattoo', 'growth', '🖋️', 0, '{name} makes a permanent decision'],
  bad_haircut:           ['Bad Haircut', 'social', '💇', -1, '{name} buys a hat'],
  night_class:           ['Night Class', 'growth', '🌜', 1, '{name} sits in a very small chair again: night class'],
  language_learned:      ['Learned a Language', 'growth', '🗣️', 2, '{name} dreams with subtitles'],
  // season 2: what a hobby can lead to
  hobby_milestone:       ['Getting Good', 'growth', '🎯', 1, 'Practice shows: {name} is getting good at it'],
  garden_prize:          ['Garden Prize', 'growth', '🥕', 2, 'Best in show: {name} and a very large vegetable'],
  cooking_contest:       ['Cooking Contest', 'growth', '🍲', 1, '{name} plates up against the clock'],
  chess_tournament:      ['Chess Tournament', 'growth', '♟️', 1, '{name} thinks for forty minutes and moves a pawn'],
  collection_complete:   ['Collection Complete', 'growth', '🧩', 2, 'The last empty space is filled. {name} does not know what to do now'],
  record_release:        ['Record Released', 'growth', '💿', 2, '{name} puts out a record'],
  big_catch:             ['Big Catch', 'growth', '🐟', 1, 'It was THIS big, says {name}, and for once it was'],
  summit_reached:        ['Summit', 'growth', '🚩', 2, '{name} stands on a summit, almost touching the sky'],
  goal_reached:          ['Goal Reached', 'growth', '✅', 2, '{name} crosses something off a very old list'],
  goal_dropped:          ['Goal Given Up', 'growth', '🍃', -1, '{name} lets an old plan go'],
  // season 2: body and weather
  food_poisoning:        ['Food Poisoning', 'health', '🦪', -1, 'It was the prawns. {name} is sure it was the prawns'],
  kidney_stone:          ['Kidney Stone', 'health', '🪨', -1, 'A very small stone brings down {name}'],
  hearing_aid:           ['Hearing Aid', 'health', '🦻', 0, '{name} hears the fridge for the first time in years'],
  hip_replacement:       ['New Hip', 'health', '🦿', -1, '{name} gets a new hip and sets off the airport gate'],
  first_grey_hair:       ['First Grey Hair', 'growth', '🪞', 0, '{name} finds one grey hair, and then its friends'],
  reading_glasses:       ['Reading Glasses', 'health', '🤓', 0, "{name}'s arms have become too short for the menu"],
  heatwave:              ['Heatwave', 'disaster', '🥵', -1, 'Someone has left the sun on: {name} sleeps on the kitchen floor'],
  big_storm:             ['Big Storm', 'disaster', '⛈️', -1, 'The wind machine is set to eleven, and {name} loses a fence'],
  snowed_in:             ['Snowed In', 'home', '❄️', 0, 'The door will not open. {name} counts the tins'],
  // season 2: the sky, time and kindness
  eclipse:               ['Eclipse', 'leisure', '🌑', 1, 'The light goes out at noon, and {name} looks up through cardboard glasses'],
  northern_lights:       ['Northern Lights', 'leisure', '🌌', 2, 'The sky department shows off for {name}'],
  meteor_shower:         ['Meteor Shower', 'leisure', '☄️', 1, '{name} runs out of wishes before the sky runs out of stars'],
  blood_donation:        ['Blood Donation', 'growth', '🩸', 1, '{name} gives half a litre for a biscuit'],
  rescue:                ['Rescue', 'growth', '🛟', 2, '{name} does not think, and saves someone'],
  time_capsule:          ['Time Capsule', 'growth', '⏳', 1, 'A tin in the ground, and {name} with a spade'],
  old_letter_found:      ['Old Letter', 'growth', '✉️', 1, 'A letter falls out of a book, and {name} sits down'],
  memoir:                ['Memoir', 'growth', '📔', 2, '{name} writes it all down. The producers read it twice'],
  // the show leaks through
  // Season 3: what families and years do
  funeral:               ['Funeral', 'family', '🕯️', -2, '{name} brings flowers for {person}'],
  child_death:           ['Losing a Child', 'family', '🥀', -2, '{name} loses {person}'],
  remembrance:           ['A Day to Remember', 'family', '🌼', -1, '{name} visits {person}, and tells the news'],
  parents_divorce:       ['Two Homes', 'childhood', '🏘️', -2, "{name}'s parents go separate ways"],
  parent_new_partner:    ['A New Face at Breakfast', 'childhood', '🥣', 0, 'Somebody new makes the pancakes, and {name} watches closely'],
  parent_job_loss:       ['Tighter at Home', 'childhood', '🧾', -1, "One of {name}'s parents is home very early"],
  home_alone:            ['Home Alone', 'childhood', '🔑', 1, '{name} has the whole house, and every light on'],
  paper_round:           ['Paper Round', 'childhood', '🗞️', 1, '{name} earns the first money of a lifetime before breakfast'],
  favourite_teacher:     ['A Good Teacher', 'school', '🍎', 1, 'Somebody at school notices {name}'],
  school_dance:          ['School Dance', 'school', '🪩', 1, '{name} stands by the wall for an hour, then does not'],
  best_friend:           ['Best Friends', 'childhood', '🤞', 2, '{name} and {person} swear it, with spit'],
  sibling_wedding:       ["A Sibling's Wedding", 'family', '💐', 2, '{person} gets married, and {name} has to hold a speech'],
  niece_nephew_born:     ['A New Generation', 'family', '🧸', 1, '{person} has a baby, and {name} gets a new title'],
  sibling_fallout:       ['Not Speaking', 'family', '🧊', -1, '{name} and {person} stop speaking'],
  sibling_peace:         ['Speaking Again', 'family', '🫖', 1, '{name} and {person} speak again, about the weather at first'],
  parent_care:           ['Looking After a Parent', 'family', '🧦', -1, 'The roles turn round: {name} looks after {person}'],
  child_first_steps:     ['Off They Go', 'family', '👣', 2, '{person} lets go of the table and walks to {name}'],
  child_learns_bike:     ['Do Not Let Go', 'family', '🚲', 1, '{name} lets go of the saddle, and {person} does not notice'],
  great_grandchild_born: ['Great-grandchild Born', 'family', '👶', 2, '{name} meets {person}: four generations in one room'],
  friend_quarrel:        ['A Quarrel', 'social', '💢', -1, '{name} says something to {person} that cannot be unsaid'],
  street_party:          ['Street Party', 'social', '🎏', 1, 'Tables on the road: {name} finally learns the names of the neighbours'],
  honeymoon:             ['Honeymoon', 'love', '🌅', 2, 'Ten days, one suitcase, no plans: {name} and {person} go away'],
  silver_wedding:        ['Silver Wedding', 'love', '🥈', 2, 'Twenty-five years: {name} and {person} dance to the same song'],
  golden_wedding:        ['Golden Wedding', 'love', '🥇', 2, 'Fifty years: {name} and {person}, still taking turns'],
  proposal_rejected:     ['Not Yet', 'love', '💍', -2, '{name} asks. {person} needs time'],
  coming_out:            ['Telling Them', 'love', '🌈', 2, '{name} tells the family who they love'],
  big_birthday:          ['A Big Birthday', 'family', '🎂', 2, '{name} turns {age}'],
  bad_boss:              ['An Impossible Boss', 'career', '🌩️', -1, '{name} counts to ten, in the corridor'],
  business_trip:         ['Business Trip', 'career', '🧳', 0, 'Two nights in a hotel with a very small kettle: {name} travels for work'],
  reply_all:             ['Reply All', 'career', '📧', -1, '{name} answers one person, and four hundred others'],
  first_day_retired:     ['The First Monday', 'career', '🪴', 0, 'The alarm does not ring, and {name} is up at six'],
  first_vote:            ['First Vote', 'growth', '🗳️', 1, '{name} votes for the first time, and folds it wrong'],
  stops_driving:         ['Handing Over the Keys', 'growth', '🗝️', -1, '{name} drives home for the last time'],
  wisdom_teeth:          ['Wisdom Teeth', 'health', '🦷', -1, '{name} speaks very slowly for three days'],
  locked_out:            ['Locked Out', 'trouble', '🚪', -1, 'The door falls shut: {name} is on the wrong side of it'],
  stuck_in_lift:         ['Between Two Floors', 'trouble', '🛗', 0, '{name} gets to know four strangers very well'],
  studio_light_falls:    ['Falling Light', 'surreal', '💡', 0, 'A studio light labelled SIRIUS falls out of a clear sky near {name}'],
  deja_vu_day:           ['Deja Vu', 'surreal', '🔁', 0, '{name} sees the same dog pass three times'],
  radio_glitch:          ['Radio Glitch', 'surreal', '📻', 0, "The car radio describes {name}'s every turn"],
  seen_that_extra:       ['Seen Him Before', 'surreal', '🧍', 0, 'The postman, the dentist, the man on the train: {name} has seen that face before'],
  rain_only_here:        ['Private Rain', 'surreal', '🌧️', 0, 'It rains on {name}, and only on {name}'],
  sky_tear:              ['Tear in the Sky', 'surreal', '🧵', 0, 'A corner of the sky flaps in the wind above {name}. By lunch it is stapled back'],
  // everything in adventures.js
  ...Object.fromEntries(ADVENTURES.map(a => [a.id, [a.name, a.category, a.icon, a.tone, a.headline]])),
  // the end
  last_goodbye:          ['Last Goodbye', 'death', '🤲', -1, 'The family gathers around {name}'],
  premature_death:       ['Death', 'death', '🌙', -2, '{name} takes a bow and leaves the set, aged {age}'],
};

/** { [eventId]: { name, category, icon, tone, headline } } for every id that can be logged. */
export const EVENT_INFO = Object.freeze(Object.fromEntries(Object.entries(INFO).map(
  ([id, [name, category, icon, tone, headline]]) =>
    [id, Object.freeze({ name, category, icon, tone, headline })])));
// ─── PACKED BUFFER LAYOUT ─────────────────────────────────────────────────────

export const DAYS = 36501; // days 0–36500 (birth through age-100 cap)

export const F = Object.freeze({
  ALIVE: 0, HEALTH: 1, SICK: 2, DISABLED: 3, CHRONIC: 4,
  EDU: 5, IN_COLLEGE: 6, DROPOUT: 7,
  EMPLOYED: 8, JOB_TIER: 9, INCOME: 10, RETIRED: 11,
  IN_REL: 12, MARRIED: 13, EVER_DIV: 14, DIV_COUNT: 15, WIDOWED: 16,
  CHILDREN: 17, FRIENDS: 18, LONELY: 19, WEALTH: 20, DEBT: 21,
  JOB_CAT: 22, HAPPY: 23, STRESS: 24, FITNESS: 25, FAME: 26, KNOWLEDGE: 27, CREATIVITY: 28, KARMA: 29,
  HOUSING: 30, PET: 31, GRANDCHILDREN: 32, COUNTRIES: 33, ADDICTION: 34, HOBBY: 35,
  DEPRESSED: 36, CANCER: 37, DEMENTIA: 38,
  HOBBY_SKILL: 39, HOBBY2: 40, COOKING: 41, BOND: 42, PURPOSE: 43,
});
export const FIELDS = 44;
const { HEALTH: F_HEALTH, FITNESS: F_FITNESS, STRESS: F_STRESS, LONELY: F_LONELY, HAPPY: F_HAPPY, KNOWLEDGE: F_KNOWLEDGE,
  CREATIVITY: F_CREATIVITY, KARMA: F_KARMA, FAME: F_FAME, WEALTH: F_WEALTH, DEBT: F_DEBT, INCOME: F_INCOME,
  HOBBY_SKILL: F_SKILL, COOKING: F_COOKING, BOND: F_BOND, PURPOSE: F_PURPOSE } = F;

// [packed field, state key, is boolean]
const LAYOUT = [
  [F.ALIVE, 'alive', 1], [F.HEALTH, 'health'], [F.SICK, 'sick', 1], [F.DISABLED, 'disabled', 1], [F.CHRONIC, 'chronicDisease', 1],
  [F.EDU, 'eduStage'], [F.IN_COLLEGE, 'inCollege', 1], [F.DROPOUT, 'collegeDropout', 1],
  [F.EMPLOYED, 'employed', 1], [F.JOB_TIER, 'jobTier'], [F.INCOME, 'incomeLevel'], [F.RETIRED, 'retired', 1],
  [F.IN_REL, 'inRelationship', 1], [F.MARRIED, 'married', 1], [F.EVER_DIV, 'everDivorced', 1], [F.DIV_COUNT, 'divorceCount'],
  [F.WIDOWED, 'widowed', 1], [F.CHILDREN, 'numChildren'], [F.FRIENDS, 'friendCount'], [F.LONELY, 'loneliness'],
  [F.WEALTH, 'wealthLevel'], [F.DEBT, 'debtLevel'], [F.JOB_CAT, 'jobCategory'], [F.HAPPY, 'happiness'], [F.STRESS, 'stress'],
  [F.FITNESS, 'fitness'], [F.FAME, 'fame'], [F.KNOWLEDGE, 'knowledge'], [F.CREATIVITY, 'creativity'], [F.KARMA, 'karma'],
  [F.HOUSING, 'housing'], [F.PET, 'pet'], [F.GRANDCHILDREN, 'grandchildren'], [F.COUNTRIES, 'countriesVisited'],
  [F.ADDICTION, 'addiction', 1], [F.HOBBY, 'hobby'], [F.DEPRESSED, 'depressed', 1], [F.CANCER, 'cancer', 1], [F.DEMENTIA, 'dementia', 1],
  [F.HOBBY_SKILL, 'hobbySkill'], [F.HOBBY2, 'hobby2'], [F.COOKING, 'cooking'], [F.BOND, 'familyBond'], [F.PURPOSE, 'purpose'],
];

function packState(buf, o, s) {
  buf[o] = +s.alive; buf[o + 1] = s.health; buf[o + 2] = +s.sick; buf[o + 3] = +s.disabled; buf[o + 4] = +s.chronicDisease;
  buf[o + 5] = s.eduStage; buf[o + 6] = +s.inCollege; buf[o + 7] = +s.collegeDropout;
  buf[o + 8] = +s.employed; buf[o + 9] = s.jobTier; buf[o + 10] = s.incomeLevel; buf[o + 11] = +s.retired;
  buf[o + 12] = +s.inRelationship; buf[o + 13] = +s.married; buf[o + 14] = +s.everDivorced; buf[o + 15] = s.divorceCount;
  buf[o + 16] = +s.widowed; buf[o + 17] = s.numChildren; buf[o + 18] = s.friendCount; buf[o + 19] = s.loneliness;
  buf[o + 20] = s.wealthLevel; buf[o + 21] = s.debtLevel; buf[o + 22] = s.jobCategory; buf[o + 23] = s.happiness;
  buf[o + 24] = s.stress; buf[o + 25] = s.fitness; buf[o + 26] = s.fame; buf[o + 27] = s.knowledge; buf[o + 28] = s.creativity;
  buf[o + 29] = s.karma; buf[o + 30] = s.housing; buf[o + 31] = s.pet; buf[o + 32] = s.grandchildren; buf[o + 33] = s.countriesVisited;
  buf[o + 34] = +s.addiction; buf[o + 35] = s.hobby; buf[o + 36] = +s.depressed; buf[o + 37] = +s.cancer; buf[o + 38] = +s.dementia;
  buf[o + 39] = s.hobbySkill; buf[o + 40] = s.hobby2; buf[o + 41] = s.cooking; buf[o + 42] = s.familyBond; buf[o + 43] = s.purpose;
}

/** Unpack a day from the typed-array buffer into a plain object. */
export function getDay(buf, day) {
  const o = (day | 0) * FIELDS, out = {};
  for (const [f, key, bool] of LAYOUT) out[key] = bool ? buf[o + f] === 1 : buf[o + f];
  return out;
}

const kinds = new Map();           // 'friend_12' → 'friend'
function kindOf(role) {
  let k = kinds.get(role);
  if (k === undefined) kinds.set(role, k = role.replace(/_\d+$/, ''));
  return k;
}

/**
 * Who is in the protagonist's life on `day`: living, already met, not yet gone.
 * partner and spouse are the same person under two ids once married; only one is ever returned.
 */
export function peopleOn(life, day) {
  const out = { spouse: null, partner: null, parents: [], siblings: [], grandparents: [], children: [], grandchildren: [], greats: [],
    friends: [], coworkers: [], pet: null };
  for (const p of life.people.values()) {
    if (p.birthDay > day || p.deathDay <= day || p.metOnDay > day) continue;
    if (p.spans ? !p.spans.some(([a, b]) => a <= day && (b === null || b > day)) : p.leftOnDay <= day) continue;
    const kind = kindOf(p.role);
    if (kind === 'mother' || kind === 'father') out.parents.push(p);
    else if (kind === 'sibling') out.siblings.push(p);
    else if (kind === 'child') out.children.push(p);
    else if (kind === 'grandchild') out.grandchildren.push(p);
    else if (kind === 'great_grandchild') out.greats.push(p);
    else if (kind === 'friend') out.friends.push(p);
    else if (kind === 'coworker') out.coworkers.push(p);
    else if (kind === 'spouse' || kind === 'partner' || kind === 'pet') out[kind] = p;
    else out.grandparents.push(p);
  }
  return out;
}

// ─── EVENT EFFECTS ────────────────────────────────────────────────────────────
// Immediate pushes, applied whenever the event is logged. Slow variables then relax back.

const KEYS = { hap: 'happiness', str: 'stress', lon: 'loneliness', hp: 'health', wea: 'wealthLevel', debt: 'debtLevel',
  kno: 'knowledge', cre: 'creativity', kar: 'karma', fame: 'fame', fit: 'fitness', bond: 'familyBond', pur: 'purpose', cook: 'cooking' };

const EFFECTS = {
  sibling_born: { hap: 3 }, first_word: { hap: 4 }, first_steps: { hap: 5 }, first_day_school: { str: 8 }, lost_tooth: { hap: 3 },
  middle_school_start: { str: 6 }, learn_bike: { hap: 8, fit: 4 }, imaginary_friend: { cre: 6, lon: -6 },
  bully_encounter: { hap: -12, str: 14, lon: 8 }, school_play: { hap: 6, cre: 5 }, science_fair: { kno: 4, hap: 5 },
  sports_win: { hap: 10, fit: 4 }, first_crush: { hap: 5, str: 4 }, first_kiss: { hap: 10 }, first_heartbreak: { hap: -14, lon: 8 },
  prom: { hap: 8 }, drivers_license: { hap: 7 }, exam_failure: { hap: -8, str: 12 }, scholarship: { hap: 10, kno: 3 },
  graduation_party: { hap: 12, str: -8 }, gap_year: { hap: 8, str: -8, kno: 3 }, college_enrollment: { hap: 6, str: 6 },
  college_dropout: { hap: -8, str: 5 }, study_abroad: { hap: 9, kno: 4, cre: 3 },
  meet_partner: { hap: 10, lon: -20 }, workplace_romance: { hap: 10, lon: -20, str: 3 }, breakup: { hap: -13, lon: 16, str: 6 },
  engagement: { hap: 12 }, marry: { hap: 15, lon: -10, wea: -3 }, wedding_anniversary: { hap: 6 },
  affair: { hap: -14, str: 18, kar: -6 }, reconciliation: { hap: 9, str: -8, kar: 2 }, divorce: { hap: -20, str: 18, lon: 18, wea: -11 },
  partner_death: { hap: -34, str: 18, lon: 32, hp: -7 }, first_child: { hap: 16, str: 10, lon: -12, wea: -4 },
  subsequent_child: { hap: 11, str: 7, wea: -3 }, pregnancy_loss: { hap: -20, str: 12 }, child_graduates: { hap: 9 },
  child_leaves_home: { hap: -3, lon: 7, str: -5 }, grandchild_born: { hap: 11, lon: -6 }, family_reunion: { hap: 6, lon: -7 },
  adopt_pet: { hap: 9, lon: -8 }, pet_death: { hap: -12, lon: 6 },
  gain_friend: { hap: 4, lon: -6 }, lose_friend: { hap: -3, lon: 5 }, friend_death: { hap: -12, lon: 9 },
  rekindled_friendship: { hap: 8, lon: -8 }, school_reunion: { hap: 4, lon: -4 }, move_city: { str: 9, lon: 14 },
  first_apartment: { hap: 9, wea: -3 }, buy_home: { hap: 11, str: 7, wea: -9, debt: 34 }, sell_home: { str: 5, wea: 6, debt: -24 },
  buy_car: { hap: 6, wea: -4, debt: 6 }, bankruptcy: { hap: -18, str: 22 }, financial_windfall: { hap: 9, wea: 15, debt: -8 },
  financial_hardship: { hap: -8, str: 13, wea: -12, debt: 12 }, lottery_win: { hap: 22, wea: 60, debt: -100, fame: 12 },
  inheritance: { debt: -8 }, stock_crash: { hap: -8, str: 13 }, scam_victim: { hap: -10, str: 12, wea: -9 },
  tax_audit: { str: 13, hap: -3, wea: -2 },
  first_job: { hap: 8, str: 5 }, new_job: { hap: 7, lon: -3 }, job_loss: { hap: -14, str: 20, lon: 6 }, promotion: { hap: 8, str: 5 },
  career_change: { hap: 3, str: 8 }, burnout: { hap: -18, str: 10, hp: -8 }, sabbatical: { hap: 11, str: -24, cre: 4 },
  award: { hap: 12, fame: 6 }, big_project: { str: 9, kno: 3, fame: 2 }, start_business: { hap: 8, str: 12, debt: 12, wea: -5 },
  business_success: { hap: 15, wea: 24, fame: 8 }, business_failure: { hap: -18, str: 22, wea: -18, debt: 22 },
  fired_scandal: { hap: -20, str: 25, kar: -10, fame: 7, lon: 10 }, union_strike: { str: 6, wea: -2, kar: 3 },
  retirement_party: { hap: 9, str: -16, lon: 4 },
  volunteer_work: { hap: 4, kar: 5, lon: -3 }, volunteer_award: { hap: 9, kar: 6, fame: 3 },
  vacation_beach: { hap: 7, str: -12, wea: -0.6 }, vacation_mountains: { hap: 7, str: -12, fit: 2, wea: -0.6 },
  vacation_abroad: { hap: 9, str: -13, kno: 1, wea: -1.4 }, concert: { hap: 5, str: -4 }, festival: { hap: 6, str: -5, lon: -4 },
  museum_visit: { hap: 3, kno: 1, cre: 2 }, sports_match: { hap: 4, str: -3, lon: -2 }, marathon: { hap: 13, fit: 7, str: -5 },
  learn_instrument: { hap: 6, cre: 9 }, new_hobby: { hap: 5, str: -4 }, publish_book: { hap: 14, fame: 13, cre: 4, wea: 2 },
  art_exhibit: { hap: 12, fame: 8, cre: 4 }, viral_moment: { hap: 3, str: 6, fame: 22 }, midlife_crisis: { hap: -10, str: 11 },
  spiritual_awakening: { hap: 9, str: -13, kar: 9 }, lifelong_dream: { hap: 20, str: -8 },
  illness_acute: { hap: -3 }, illness_recovery: { hp: 5, hap: 3 }, injury_minor: { hp: -4, hap: -2 },
  injury_serious: { hp: -18, hap: -10, str: 9, fit: -10 }, health_recovery_boost: { hp: 9, hap: 4 },
  chronic_disease_onset: { hp: -9, hap: -11, str: 9 }, surgery: { hp: -5, str: 9 }, cancer_diagnosis: { hp: -14, hap: -19, str: 23 },
  cancer_remission: { hp: 12, hap: 18, str: -15 }, heart_attack: { hp: -26, hap: -12, str: 12, fit: -10 },
  stroke: { hp: -25, hap: -14, str: 11, fit: -12 }, dementia_onset: { hp: -8, hap: -8 }, depression_episode: { hap: -14, str: 6 },
  therapy: { hap: 6, str: -9 }, addiction_onset: { hap: -7, str: 6, hp: -4, kar: -3 }, addiction_recovery: { hap: 13, hp: 5, kar: 4 },
  move_care_home: { hap: -7, lon: 8, str: -4 },
  serious_accident: { hp: -26, hap: -12, str: 13, fit: -10 }, car_crash: { hp: -14, hap: -9, str: 13, wea: -3 },
  house_fire: { hap: -18, str: 24, wea: -18 }, natural_disaster: { hap: -10, str: 15, wea: -7 }, burglary: { hap: -8, str: 13, wea: -4 },
  lawsuit: { hap: -6, str: 15, wea: -4 }, jury_duty: { str: 3, kar: 1 }, arrested: { hap: -15, str: 20, kar: -11, wea: -3 },
  studio_light_falls: { str: 5 }, deja_vu_day: { str: 3 }, radio_glitch: { str: 4 }, last_goodbye: { hap: 6, lon: -25 },
};
// Season 2: the new events, and what the older ones do to family bond and purpose.
for (const [id, fx] of Object.entries({
  first_haircut: { str: 2 }, learn_swim: { hap: 7, fit: 4 }, treehouse: { hap: 8, cre: 3 }, lemonade_stand: { hap: 5, kno: 1 }, sleepover: { hap: 6, lon: -6 }, chickenpox: { hp: -5, hap: -4 },
  broken_bone: { hp: -8, hap: -6, fit: -5 }, summer_camp: { hap: 7, lon: -6, fit: 2 }, school_trip: { hap: 5, kno: 1, lon: -2 }, spelling_bee: { str: 4, kno: 3, hap: 3 }, first_phone: { hap: 6, lon: -3 },
  got_glasses: { hap: -1, kno: 2 }, braces: { hap: -4, str: 3 }, detention: { hap: -4, str: 5 }, first_snow: { hap: 9 }, learn_to_cook: { cook: 14, hap: 4 }, all_nighter: { str: 7, hp: -1, kno: 1 },
  student_protest: { hap: 3, kar: 3, pur: 5 }, internship: { kno: 3, str: 3, pur: 3 }, roommate_trouble: { str: 7, hap: -4 },
  blind_date: { hap: 1, str: 2, lon: -2 }, move_in_together: { hap: 9, lon: -10, wea: 2 }, ran_into_ex: { str: 4 }, surprise_party: { hap: 11, lon: -9 }, wedding_guest: { hap: 5, lon: -4 }, housewarming: { hap: 6, lon: -6 },
  new_neighbour: { hap: 2, lon: -4 }, neighbour_feud: { str: 9, hap: -4, kar: -2 }, favourite_cafe_closes: { hap: -4, lon: 2 }, child_first_day_school: { hap: 3, bond: 2 }, child_sick: { str: 6, hap: -2, bond: 1 },
  child_in_trouble: { str: 9, hap: -5, bond: -3 }, child_wedding: { hap: 11, bond: 6, wea: -3 }, parent_moves_in: { str: 7, bond: 7, lon: -4 }, grandchild_visit: { hap: 6, lon: -7, bond: 4, pur: 2 }, lost_pet: { hap: -10, str: 9 }, pet_found: { hap: 13, str: -9 },
  job_interview: { str: 5 }, remote_work: { str: -5, lon: 4, hap: 3 }, pay_cut: { hap: -6, str: 7, wea: -2 }, coworker_farewell: { hap: -1, lon: 3 }, patent: { hap: 9, fame: 4, wea: 5, pur: 7 }, keynote: { hap: 4, str: 4, fame: 6 },
  mentor_someone: { hap: 5, pur: 8, kar: 3 }, found_money: { hap: 4, wea: 0.5 }, lost_wallet: { hap: -4, str: 6, wea: -0.7 }, home_renovation: { str: 8, wea: -4, hap: 2 }, car_breakdown: { str: 6, hap: -3, wea: -1 },
  road_trip: { hap: 8, str: -9, lon: -3 }, camping_disaster: { hap: -2, str: 3, bond: 2 }, cruise: { hap: 8, str: -12, wea: -2.5 }, ski_trip: { hap: 7, str: -8, fit: 2, wea: -1.4 }, tattoo: { hap: 4 }, bad_haircut: { hap: -4, str: 2 },
  night_class: { kno: 3, lon: -3, pur: 3 }, language_learned: { kno: 5, hap: 7, pur: 4 }, hobby_milestone: { hap: 6, pur: 4, cre: 1 }, garden_prize: { hap: 10, fame: 2, pur: 4 }, cooking_contest: { hap: 5, cook: 4, fame: 2 },
  chess_tournament: { hap: 4, kno: 1, str: 2 }, collection_complete: { hap: 11, pur: -4 }, record_release: { hap: 13, fame: 11, cre: 4, pur: 6 }, big_catch: { hap: 7, str: -4 }, summit_reached: { hap: 12, fit: 3, str: -7, pur: 5 },
  goal_reached: { hap: 12, pur: 12, str: -5 }, goal_dropped: { hap: -5, pur: -8, str: -2 }, food_poisoning: { hp: -6, hap: -4 }, kidney_stone: { hp: -7, hap: -6, str: 5 }, hearing_aid: { lon: -6, hap: 2 }, hip_replacement: { hp: -3, fit: 5, str: 5 },
  first_grey_hair: { hap: -2 }, reading_glasses: { kno: 1 }, heatwave: { str: 6, hp: -2, hap: -2 }, big_storm: { str: 7, hap: -2, wea: -0.8 }, snowed_in: { str: -2, bond: 2, lon: 2 },
  eclipse: { hap: 5 }, northern_lights: { hap: 11, str: -6 }, meteor_shower: { hap: 5, str: -3 }, blood_donation: { kar: 4, hap: 2 }, rescue: { hap: 9, kar: 9, fame: 5, pur: 8 }, time_capsule: { hap: 4 }, old_letter_found: { hap: 3, lon: -2 },
  memoir: { hap: 9, pur: 9, fame: 3 }, seen_that_extra: { str: 4 }, rain_only_here: { str: 4 }, sky_tear: { str: 5 },
  family_reunion: { bond: 7 }, divorce: { bond: -10, pur: -6 }, first_child: { bond: 10, pur: 14 }, subsequent_child: { bond: 5, pur: 5 }, marry: { bond: 7, pur: 5 }, partner_death: { pur: -18 }, retirement_party: { pur: -9 }, promotion: { pur: 4 },
  first_job: { pur: 6 }, job_loss: { pur: -11 }, big_project: { pur: 5 }, volunteer_work: { pur: 3 }, spiritual_awakening: { pur: 15 }, midlife_crisis: { pur: -15 }, lifelong_dream: { pur: 16 }, burnout: { pur: -12 }, affair: { bond: -8 },
  reconciliation: { bond: 6 }, child_leaves_home: { bond: -4, pur: -5 }, grandchild_born: { bond: 6, pur: 5 }, move_city: { bond: -5 }, start_business: { pur: 9 }, business_failure: { pur: -12 }, sibling_born: { bond: 2 },
})) EFFECTS[id] = { ...EFFECTS[id], ...fx };
Object.assign(EFFECTS, {
  funeral: { hap: -5, lon: -3, bond: 3 }, child_death: { pur: -26, bond: -4, hp: -6 }, remembrance: { hap: -2, bond: 2, pur: 1 }, parents_divorce: { hap: -16, str: 13, lon: 7, bond: -13 }, parent_new_partner: { str: 4, bond: 2 },
  parent_job_loss: { hap: -5, str: 6 }, home_alone: { hap: 4, pur: 2 }, paper_round: { hap: 3, fit: 2, pur: 3 }, favourite_teacher: { hap: 6, kno: 5, pur: 6 }, school_dance: { hap: 5, lon: -3 }, best_friend: { hap: 9, lon: -12 },
  sibling_wedding: { hap: 7, bond: 6 }, niece_nephew_born: { hap: 5, bond: 5 }, sibling_fallout: { hap: -7, bond: -9, str: 4 }, sibling_peace: { hap: 8, bond: 9 }, parent_care: { str: 10, bond: 5, pur: 4, hap: -3 },
  child_first_steps: { hap: 9, bond: 5, pur: 3 }, child_learns_bike: { hap: 6, bond: 4 }, great_grandchild_born: { hap: 11, bond: 6, pur: 6, lon: -6 }, friend_quarrel: { hap: -5, lon: 4, str: 4 }, street_party: { hap: 6, lon: -8 },
  honeymoon: { hap: 9, str: -14, wea: -1.5 }, silver_wedding: { hap: 10, bond: 6 }, golden_wedding: { hap: 13, bond: 8, pur: 5 }, proposal_rejected: { hap: -15, str: 8, lon: 6 }, coming_out: { hap: 11, str: -8, lon: -8, pur: 5 },
  big_birthday: { hap: 5, lon: -4 }, bad_boss: { hap: -6, str: 10 }, business_trip: { str: 3, lon: 2 }, reply_all: { str: 8, hap: -3 }, first_day_retired: { pur: -3, str: -4 }, first_vote: { pur: 4, kar: 1 }, stops_driving: { hap: -6, pur: -5, lon: 3 },
  wisdom_teeth: { hp: -3, hap: -3 }, locked_out: { str: 4 }, stuck_in_lift: { str: 3, lon: -2 },
});
for (const a of ADVENTURES) EFFECTS[a.id] = a.fx;
// Pre-compile to flat [key, delta, ...] arrays: this runs for every event.
const FX = Object.fromEntries(Object.entries(EFFECTS).map(([id, fx]) => [id, Object.entries(fx).flatMap(([k, v]) => [KEYS[k], v])]));

// Dense index per event id, for the per-life counters.
const ID = Object.freeze(Object.fromEntries(Object.keys(INFO).map((id, i) => [id, i])));
const N_IDS = Object.keys(INFO).length;

// ─── HAZARDS ──────────────────────────────────────────────────────────────────
// Each entry: id, rate(s, t) in expected events per year (0 when impossible), and optionally
// run(sim, rng) when the event does more than its EFFECTS. y = age in years (fractional).
// once: at most one per life. gap: minimum days between two of them.

const inSchool = s => s.eduStage >= 2 && s.eduStage <= 3;
const working = s => s.employed && !s.retired;
const motherAge = s => (s.sex === 0 ? s.y : s.partner && s.partner.sex === 0 ? (s.day - s.partner.birthDay) / YEAR : s.y);
const fertility = s => { const m = motherAge(s); return m < 18 || m > 46 ? 0 : m < 36 ? 1 : m < 39 ? 0.7 : m < 42 ? 0.3 : 0.08; };
const lean = (x, k) => 1 + (x - 0.5) * k;          // a trait in 0..1 as a factor around 1
const SUN = [0.35, 0.9, 2, 0.75], ICE = [3.2, 0.5, 0, 0.3], MILD = [0.35, 1.1, 1.8, 0.75];
const inSeason = (s, w) => (s.warm ? 1 : w[s.season]);
const nights = s => s.active * (s.y < 6 ? 0 : 1);
const since = (s, i) => s.day - s.last[i];       // days since the last such event; huge if never

function childRate(s) {
  if (!s.inRelationship || s.partner === null || s.y < 17) return 0;
  const f = fertility(s) * (s.partner.sex === s.sex ? 0.3 : 1);
  const wants = s.numBorn < s.desiredKids;
  if (s.numBorn > 0 && s.day - s.lastBirth < 420) return 0;
  const base = s.married ? (wants ? (s.numBorn ? 0.5 : 0.52) : 0.012) : (wants && s.y > 24 ? 0.09 : 0.012);
  return base * f;
}

function deathRate(s, t) {
  const y = s.y;
  const h = s.hazard;
  h.birth    = y < 1 ? 0.0045 : 0;
  h.accident = y < 1 ? 0 : y < 15 ? 0.0003 : y < 35 ? 0.0011 * (1.4 - t.resilience * 0.8) : y < 70 ? 0.0005 : 0.002;
  h.addiction = s.addiction ? 0.006 : 0;
  h.cancer   = s.cancer ? 0.05 + 0.0022 * y : 0;
  h.acute    = s.day < s.acuteUntil ? 1.5 : 0;
  const ref  = 82 - (y > 40 ? (y - 40) * 0.4 : 0) - (y > 75 ? (y - 75) * 0.5 : 0);   // typical health at this age
  h.natural  = 0.00012 + 0.88e-5 * Math.exp(0.1 * y) * Math.exp((ref - s.health) / 26) * Math.exp(0.7 * (0.5 - t.baseHealth))
             * (s.dementia ? 1.5 : 1);
  return h.birth + h.accident + h.addiction + h.cancer + h.acute + h.natural;
}

// Outside these ages the rate of the older hazards is 0 anyway: not asking saves time.
const AGES = {
  imaginary_friend: [2.8, 7], bully_encounter: [6, 16], school_play: [6, 18.1], science_fair: [8, 18.1], sports_win: [7, 22], first_crush: [10, 18], first_kiss: [13.5, 30],
  drivers_license: [16.6, 60], college_enrollment: [19, 32], first_job: [17.5, 200], new_job: [17.5, 68], job_loss: [17.5, 200], promotion: [17.5, 63], career_change: [17.5, 56],
  burnout: [17.5, 200], sabbatical: [28, 200], award: [17.5, 200], big_project: [17.5, 200], start_business: [22, 60], business_success: [22, 200], business_failure: [22, 200],
  fired_scandal: [17.5, 200], union_strike: [17.5, 200], retirement_party: [56, 200], move_care_home: [72, 200], dementia_onset: [62, 200], heart_attack: [32, 200], stroke: [40, 200],
  chronic_disease_onset: [28, 200], jury_duty: [21, 75], arrested: [15, 75], bankruptcy: [22, 200], financial_hardship: [19, 200], financial_windfall: [18, 200], lottery_win: [18, 200],
  stock_crash: [28, 200], scam_victim: [18, 200], tax_audit: [25, 85], lawsuit: [22, 85], first_apartment: [18, 200], buy_home: [23, 78], buy_car: [18, 80], meet_partner: [15.5, 200],
  workplace_romance: [19, 60], breakup: [15, 200], engagement: [20, 200], affair: [18, 200], reconciliation: [18, 200], divorce: [18, 200], first_child: [17, 200],
  subsequent_child: [17, 200], pregnancy_loss: [17, 200], rekindled_friendship: [20, 200], marathon: [18, 68], learn_instrument: [7, 75], publish_book: [20, 200], art_exhibit: [16, 200],
  viral_moment: [12, 200], volunteer_work: [14, 200], volunteer_award: [14, 200], midlife_crisis: [38, 56], spiritual_awakening: [18, 200], lifelong_dream: [32, 200], therapy: [8, 200],
  addiction_onset: [15, 200], addiction_recovery: [15, 200], depression_episode: [13, 200], concert: [13, 200], festival: [15, 200], college_dropout: [17, 45], study_abroad: [17, 45],
  exam_failure: [12, 45],
};
// After one of these nobody goes looking for adventures.
const HURTS = new Set(Object.keys(INFO).filter(id => INFO[id][3] <= -2 || INFO[id][1] === 'death' || /^(divorce|breakup|funeral|move_care_home|surgery|hip_replacement)$/.test(id)));
/** A row of adventures.js as a hazard: how likely it is for this person, now. */
const ADVENTUROUS = 0.67;            // how much of adventures.js fits into a life
function adventure(a) {
  const { is } = a, idx = ID[a.id], after = a.after && ID[a.after.id], season = is.has('summer') ? SUN : is.has('winter') ? ICE : is.has('mild') || is.has('warm') ? MILD : null, likes = [...'OCEANI'].filter(x => is.has(x));
  const when = is.has('dry') ? w => w.kind !== 'rain' && w.kind !== 'snow' && !w.storm : is.has('clear') ? w => w.kind === 'clear' : is.has('warm') ? w => w.hi >= 18 && w.kind !== 'rain' && !w.storm : is.has('snow') ? w => w.snowDepth > 4 : is.has('windy') ? w => w.wind >= 0.4 && w.kind !== 'rain' : null;
  const unless = Object.entries({ friends: s => !(s.friendCount > 0), couple: s => !s.inRelationship && !s.married, kids: s => !(s.numChildren > 0), grandkids: s => !(s.grandchildren > 0), retired: s => !s.retired, work: s => !working(s), school: s => !inSchool(s),
    pet: s => !s.pet, rich: s => s.wealthLevel < 38, car: s => !s.count[ID.buy_car], snow: s => s.season !== 0 || s.climate.snow < 0.2 }).filter(([k]) => is.has(k)).map(([, f]) => f); if (a.hobby) unless.push(s => !a.hobby.some(h => has(s, h)));
  const fate = is.has('fate'), run = a.who ? (sim, rng, e) => { const p = sim.somebody(a.who); if (p) e.personId = p.id; else sim.undo(e); } : a.over?.kind === 'grief' ? (sim, rng, e) => { e.personId = sim.s.kept.grief[a.over.theme].personId; } : null;
  return { id: a.id, once: is.has('once'), gap: a.gap * YEAR, ages: a.ages, when, span: when ? 12 : 0, calm: true, run, rate(s, t) {
    if (a.over) { const o = s.kept[a.over.kind][a.over.theme], y = o ? (s.day - o.day) / YEAR : -1; if (!o || y < a.over.from || y > a.over.to) return 0; }
    if (after !== undefined) { const y = since(s, after) / YEAR; if (!s.count[after] || y < a.after.from || y > a.after.to) return 0; }
    if (s.sick || s.dementia || s.day - s.hurt < 16) return 0; for (let i = 0; i < unless.length; i++) if (unless[i](s)) return 0;
    let r = ADVENTUROUS * a.rate * s.active * (season ? inSeason(s, season) : 1); if (fate) return a.who && !s.kept.sim.somebody(a.who) ? 0 : r; const own = s.tastes[a.id] ??= taste(s.seed, a.id); r *= after !== undefined ? Math.max(0.6, own) : own;
    for (const k of likes) r *= k === 'I' ? lean(t.introversion, 1.1) : lean(t[BIG5[k]], 1.1); return r;
  } };
}

const HAZARDS = [
  { id: 'premature_death', rate: deathRate, run: (sim, rng) => sim.beginDeath(rng) },

  // ── Health ───────────────────────────────────────────────────────────────────
  { id: 'illness_acute',
    rate(s) {
      if (s.sick) return 0;
      const y = s.y;
      const base = y < 1 ? 1.4 : y < 6 ? 2.4 : y < 12 ? 1.8 : y < 18 ? 1.2 : y < 65 ? 0.85 : 1.1;
      return 0.75 * base * (s.warm ? 1 : s.season === 0 ? 1.65 : s.season === 2 ? 0.65 : 0.85) * (1.4 - s.health / 200);
    },
    run(sim, rng) { sim.s.sick = true; sim.add('health', -(5 + rng() * 6 + (sim.s.y > 65 ? 4 : 0))); } },
  { id: 'illness_recovery', rate: (s, t) => (s.sick ? 52 * (0.6 + t.resilience * 0.5) * (s.y > 70 ? 0.6 : 1) : 0),
    run(sim) { sim.s.sick = false; } },
  { id: 'injury_minor', gap: 30, rate: s => (s.y < 1 ? 0.05 : s.y < 16 ? 0.35 : s.y < 70 ? 0.13 : 0.22) },
  { id: 'injury_serious', gap: 200, rate: s => (s.y < 2 ? 0 : s.y < 60 ? 0.0065 : 0.012 + (s.y > 75 ? 0.012 : 0)) * (s.jobCategory === 3 && s.employed ? 1.6 : 1),
    run(sim, rng) { if (rng() < (sim.s.y > 65 ? 0.2 : 0.09)) sim.s.disabled = true; } },
  { id: 'health_recovery_boost', gap: 150, rate: s => (!s.sick && s.health < s.eq.health - 9 ? 1.1 : 0) },
  { id: 'chronic_disease_onset', once: true,
    rate: s => (s.y < 28 ? 0 : 0.0030 * Math.exp((s.y - 28) * 0.055) * (1.9 - s.health / 80) * (s.addiction ? 2 : 1) * (1.35 - s.fitness / 140)),
    run(sim) { sim.s.chronicDisease = true; } },
  { id: 'cancer_diagnosis', gap: 700,
    rate: s => (s.cancer || s.y < 3 ? 0 : (0.00018 + 0.0000145 * Math.exp(0.093 * Math.min(s.y, 84)) * 0.58) * (s.chronicDisease ? 1.35 : 1)
      * (s.addiction ? 1.6 : 1) * (s.count[ID.cancer_diagnosis] ? 2 : 1) * (s.y > 40 ? 1.5 : 1) * 1.22),
    run(sim) { sim.s.cancer = true; } },
  { id: 'cancer_remission', rate: s => (s.cancer && since(s, ID.cancer_diagnosis) > 60 ? 0.75 * (s.y > 75 ? 0.6 : 1) : 0), run(sim) { sim.s.cancer = false; } },
  { id: 'heart_attack', gap: 400,
    rate: s => (s.y < 32 ? 0 : 0.0007 * Math.exp((s.y - 40) * 0.06) * (s.sex ? 1.3 : 0.75) * (s.chronicDisease ? 1.7 : 1) * (1.5 - s.fitness / 100) * (s.stress > 50 ? 1.5 : 1)),
    run(sim) { sim.acute('heart attack'); } },
  { id: 'stroke', gap: 400, rate: s => (s.y < 40 ? 0 : 0.00045 * Math.exp((s.y - 40) * 0.066) * (s.chronicDisease ? 1.7 : 1) * (1.4 - s.fitness / 100)),
    run(sim, rng) { sim.acute('stroke'); if (rng() < 0.4) sim.s.disabled = true; } },
  { id: 'dementia_onset', once: true, rate: s => (s.y < 62 ? 0 : 0.0032 * Math.exp((s.y - 65) * 0.115) * (1.45 - s.knowledge / 100)),
    run(sim) { sim.s.dementia = true; } },
  { id: 'surgery', gap: 300,
    rate: s => (s.cancer ? 0.7 : 0) + (since(s, ID.heart_attack) < 60 || since(s, ID.injury_serious) < 40 ? 3 : 0)
      + (s.y < 2 ? 0 : s.y < 45 ? 0.007 : 0.02) + (s.chronicDisease ? 0.015 : 0) },
  { id: 'depression_episode', gap: 700,
    rate: (s, t) => (s.depressed || s.y < 13 ? 0 : (0.0022 + (s.happiness < 42 ? 0.0021 * (42 - s.happiness) : 0)) * (1.45 - t.resilience * 0.9) * lean(t.neuroticism, 0.6) * (s.season === 0 ? 1 + s.climate.gloom * 0.12 : 0.9) * (s.count[ID.depression_episode] ? 2.2 : 1)),
    run(sim, rng) { sim.s.depressed = true; sim.s.depressedUntil = sim.d + 100 + rng() * 420; } },
  { id: 'therapy', gap: 500, rate: s => (s.y < 8 ? 0 : 0.003 + (s.depressed ? 1.1 : 0) + (s.addiction ? 0.3 : 0) + (s.happiness < 38 ? 0.12 : 0) + (since(s, ID.burnout) < 200 ? 0.6 : 0)),
    run(sim) { const s = sim.s; if (s.depressed) s.depressedUntil = Math.min(s.depressedUntil, sim.d + 110); } },
  { id: 'addiction_onset', gap: 500,
    rate: (s, t) => (s.addiction || s.y < 15 ? 0 : 0.00155 * (s.y < 40 ? 1.5 : s.y < 65 ? 0.8 : 0.2) * (1.75 - t.resilience * 1.3)
      * (s.stress > 45 ? 1.8 : 1) * (s.depressed ? 3 : 1) * (s.count[ID.addiction_onset] ? 5 : 1)),
    run(sim) { sim.s.addiction = true; } },
  { id: 'addiction_recovery', rate: s => (s.addiction && since(s, ID.addiction_onset) > 150 ? 0.13 + (since(s, ID.therapy) < 500 ? 0.4 : 0) : 0), run(sim) { sim.s.addiction = false; } },
  { id: 'move_care_home', once: true,
    rate: s => (s.y < 72 || s.housing === 5 ? 0 : 0.004 + (s.dementia ? 0.24 : 0) + (s.health < 38 ? 0.05 : 0) + (s.y > 86 ? 0.035 : 0) + (s.disabled ? 0.02 : 0)) * (s.married ? 0.5 : 1),
    run(sim) { sim.s.housing = 5; sim.rehomePet(); } },

  // ── Trouble ──────────────────────────────────────────────────────────────────
  { id: 'serious_accident', gap: 300, rate: s => (s.y < 2 ? 0.0005 : 0.0028) * (s.jobCategory === 3 && s.employed ? 1.5 : 1),
    run(sim, rng) { if (rng() < 0.15) sim.s.disabled = true; } },
  { id: 'car_crash', gap: 300, rate: s => (!s.license ? 0.001 : (s.y < 25 ? 0.013 : s.y < 72 ? 0.0055 : 0.008) * s.active),
    run(sim, rng) { if (rng() < 0.06) sim.s.disabled = true; } },
  { id: 'house_fire', rate: s => (s.housing === 5 ? 0 : 0.0003), run(sim, rng) { for (const x of [...sim.s.kept.held]) if (rng() < 0.5) { sim.s.kept.held.splice(sim.s.kept.held.indexOf(x), 1); sim.thing(null, x, `lost in the fire, when ${sim.name.first} was ${Math.floor(sim.s.y)}`, 'gone'); } } },
  { id: 'natural_disaster', gap: 700, rate: () => 0.0035 },
  { id: 'power_outage', gap: 250, rate: () => 0.09 },
  { id: 'burglary', gap: 400, rate: s => (s.housing === 5 || s.y < 5 ? 0 : 0.0023) },
  { id: 'lawsuit', gap: 700, rate: s => (s.y < 22 || s.y > 85 ? 0 : 0.0025 + (s.business ? 0.02 : 0) + (s.jobTier === 4 && s.employed ? 0.008 : 0)) },
  { id: 'jury_duty', gap: 1500, rate: s => (s.y < 21 || s.y > 75 ? 0 : 0.011) },
  { id: 'arrested', gap: 500, rate: s => (s.y < 15 || s.y > 75 ? 0 : (s.sex ? 0.0024 : 0.0007) * (s.y < 32 ? 2.4 : 0.6) * (s.karma < 45 ? 2 : 1) * (s.addiction ? 4 : 1)),
    run(sim, rng) { if (sim.s.employed && !sim.s.business && rng() < 0.3) sim.endJob(); } },
  { id: 'studio_light_falls', once: true, rate: s => (s.y < 4 ? 0 : 0.00028) },
  { id: 'deja_vu_day',        once: true, rate: s => (s.y < 6 ? 0 : 0.00032) },
  { id: 'radio_glitch',       once: true, rate: s => (s.license ? 0.0004 : 0) },

  // ── Money ────────────────────────────────────────────────────────────────────
  { id: 'bankruptcy', gap: 3000, rate: s => (s.y > 22 && s.wealthLevel < 24 && s.debtLevel > 34 ? 0.045 + (s.debtLevel - 34) * 0.004 : 0),
    run(sim) { const s = sim.s; s.wealthLevel = Math.min(s.wealthLevel, 3); s.debtLevel = 8; if (s.housing === 3 || s.housing === 4) { s.housing = 2; } } },
  { id: 'financial_windfall', gap: 1000, rate: s => (s.y < 18 ? 0 : 0.0055) },
  { id: 'financial_hardship', gap: 500, rate: s => (s.y < 19 ? 0 : 0.008 + (s.wealthLevel < 25 ? 0.035 : 0) + (!s.employed && !s.retired && !s.inCollege ? 0.05 : 0)) },
  { id: 'lottery_win', once: true, rate: s => (s.y < 18 ? 0 : 0.00016) },
  { id: 'stock_crash', gap: 2500, rate: s => (s.y > 28 && s.wealthLevel > 48 ? 0.016 : 0), run(sim) { sim.add('wealthLevel', -sim.s.wealthLevel * 0.2); } },
  { id: 'scam_victim', gap: 1500, rate: s => (s.y < 18 ? 0 : (s.y < 65 ? 0.0028 : 0.009) * (1.5 - s.knowledge / 100)) },
  { id: 'tax_audit', gap: 1500, rate: s => (s.y < 25 || s.y > 85 ? 0 : 0.003 + (s.business ? 0.02 : 0) + (s.wealthLevel > 65 ? 0.007 : 0)) },

  // ── Home ─────────────────────────────────────────────────────────────────────
  { id: 'first_apartment', once: true, rate: s => (s.y < 18 || s.housing > 1 || s.eduStage < 4 ? 0 : s.inCollege ? 0.12 : s.employed ? 0.75 + (s.y > 26 ? 0.7 : 0) : 0.12),
    run(sim, rng) { sim.leaveNest(2); sim.warmHouse(rng); } },
  { id: 'buy_home', gap: 2500,
    rate(s) {
      if (s.y < 23 || s.y > 78) return 0;
      if (s.housing === 2) return s.wealthLevel < 30 || !(s.employed || s.wealthLevel > 55) ? 0 : 0.07 + (s.married ? 0.09 : 0) + (s.numChildren ? 0.06 : 0) + (s.wealthLevel > 55 ? 0.07 : 0);
      return s.housing === 3 && s.wealthLevel > 66 && s.employed ? 0.035 : 0;
    },
    run(sim, rng) { const s = sim.s; s.housing = s.housing === 3 || s.wealthLevel > 60 ? 4 : 3; sim.warmHouse(rng); } },
  { id: 'sell_home', gap: 1500,
    rate: s => (s.housing !== 3 && s.housing !== 4 ? 0 : 0.004 + (s.y > 66 ? 0.014 : 0) + (since(s, ID.divorce) < 400 ? 0.3 : 0) + (s.debtLevel > 55 && s.wealthLevel < 25 ? 0.12 : 0)),
    run(sim) { const s = sim.s; s.housing = s.housing === 4 && s.wealthLevel > 40 ? 3 : 2; } },
  { id: 'buy_car', gap: 1500, rate: s => (s.license && s.y >= 18 && s.y < 80 && s.wealthLevel > 20 && s.housing < 5 ? 0.11 + (s.count[ID.buy_car] ? 0 : 0.12) : 0), run: (sim, rng, e) => { e.vehicle = sim.chooseCar(rng); } },
  { id: 'move_city', gap: 500, rate: (s, t) => (s.housing < 2 || s.housing > 4 ? 0 : (s.y < 35 ? 0.082 : s.y < 50 ? 0.036 : s.y < 72 ? 0.018 : 0.006) * (0.75 + t.ambition * 0.5) * (s.numChildren && s.y < 50 ? 0.7 : 1) * lean(t.openness, 0.9)),
    run: (sim, rng, e) => sim.moveCity(rng, e) },

  // ── Love ─────────────────────────────────────────────────────────────────────
  { id: 'first_crush', once: true, rate: s => (s.y < 10 || s.y > 18 ? 0 : 0.35) },
  { id: 'first_kiss', once: true, rate: (s, t) => (s.y < 13.5 || s.y > 30 ? 0 : (0.28 - t.introversion * 0.14) * (s.inRelationship ? 12 : 1)) },
  { id: 'meet_partner', gap: 45,
    rate(s, t) {
      if (s.inRelationship || s.y < 15.5 || s.housing === 5) return 0;
      const y = s.y;
      const age = y < 18 ? 0.45 : y < 34 ? 1 : y < 45 ? 0.6 : y < 60 ? 0.24 : y < 75 ? 0.07 : 0.015;
      return (0.98 - 0.42 * t.introversion) * age * (s.solo ? 0.12 : 1) * (s.widowed ? 0.4 : 1) * (s.addiction ? 0.6 : 1);
    },
    run: (sim, rng) => sim.meetPartner(rng) },
  { id: 'workplace_romance', gap: 1500, rate: s => (working(s) && !s.inRelationship && s.y >= 19 && s.y < 60 && s.coworkers.length ? 0.045 * (s.solo ? 0.2 : 1) : 0),
    run: (sim, rng) => sim.workRomance(rng) },
  { id: 'breakup', rate: s => (!s.inRelationship || s.married ? 0 : (s.engaged ? 0.05 : s.y < 20 ? 0.6 : s.y < 25 ? 0.33 : 0.17) * (s.day - s.relStart > 1500 ? 0.6 : 1) + (s.addiction ? 0.15 : 0)),
    run(sim) { sim.endRelationship('breakup'); } },
  { id: 'engagement',
    rate: s => (!s.inRelationship || s.married || s.engaged || s.y < 20 || s.day - s.relStart < 240 ? 0 : (s.y < 23 ? 0.07 : s.y < 26 ? 0.2 : s.y < 36 ? 0.42 : s.y < 50 ? 0.25 : 0.1) * (s.divorceCount ? 0.6 : 1) * (s.solo ? 0.25 : 1)),
    run: (sim, rng) => sim.engage(rng) },
  { id: 'affair', gap: 1800, rate: (s, t) => (s.married ? 0.0065 * lean(t.agreeableness, -0.9) * lean(t.conscientiousness, -0.6) * (since(s, ID.midlife_crisis) < 900 ? 4 : 1) * (s.karma < 45 ? 1.5 : 1) * (s.y > 65 ? 0.25 : 1) : 0) },
  { id: 'reconciliation', gap: 900, rate: s => (s.married && since(s, ID.affair) < 900 && since(s, ID.affair) < since(s, ID.reconciliation) ? 0.45 : 0) },
  { id: 'divorce',
    rate(s, t) {
      if (!s.married) return 0;
      const m = (s.day - s.marriedOn) / YEAR;
      const troubled = since(s, ID.affair) < 900 && since(s, ID.affair) < since(s, ID.reconciliation);
      return ((m < 1 ? 0.006 : m < 9 ? 0.0225 : m < 20 ? 0.0155 : 0.004) + (troubled ? 0.3 : 0) + (s.addiction ? 0.05 : 0) + (s.stress > 55 ? 0.012 : 0))
        * (1.25 - t.resilience * 0.5) * lean(t.agreeableness, -0.7) * lean(t.neuroticism, 0.4) * (s.divorceCount ? 1.4 : 1) * (s.y > 70 ? 0.3 : 1);
    },
    run(sim) { const s = sim.s; s.everDivorced = true; s.divorceCount++; sim.endRelationship('divorce'); } },

  // ── Family ───────────────────────────────────────────────────────────────────
  { id: 'first_child', rate: s => (s.numBorn === 0 ? childRate(s) : 0), run: (sim, rng) => sim.haveChild(rng) },
  { id: 'subsequent_child', rate: s => (s.numBorn > 0 ? childRate(s) : 0), run: (sim, rng) => sim.haveChild(rng) },
  { id: 'pregnancy_loss', gap: 200, rate: s => childRate(s) * (motherAge(s) > 36 ? 0.25 : 0.1) },
  { id: 'family_reunion', gap: 300, rate: s => (s.kin > 1 ? 0.15 : 0) },
  { id: 'adopt_pet', gap: 400, rate: s => (s.pet || s.y < 3 || s.housing === 1 || s.housing === 5 || s.y > 82 ? 0 : (s.y < 18 ? 0.075 : s.housing >= 3 ? 0.09 : 0.04) * (s.loneliness > 45 ? 1.4 : 1)),
    run: (sim, rng) => sim.adoptPet(rng) },

  // ── School ───────────────────────────────────────────────────────────────────
  { id: 'imaginary_friend', once: true, rate: (s, t) => (s.y > 2.8 && s.y < 7 ? 0.06 + t.introversion * 0.1 : 0) },
  { id: 'bully_encounter', gap: 250, rate: (s, t) => (inSchool(s) && s.y < 16 ? 0.05 + t.introversion * 0.09 : 0) },
  { id: 'school_play', gap: 300, rate: (s, t) => (inSchool(s) ? 0.08 + s.creativity * 0.0015 + (1 - t.introversion) * 0.05 : 0) },
  { id: 'science_fair', gap: 300, rate: (s, t) => (inSchool(s) && s.y > 8 ? 0.05 + t.ambition * 0.08 : 0) },
  { id: 'sports_win', gap: 250, rate: s => (s.y > 7 && s.y < 22 && s.eduStage > 1 ? Math.max(0, s.fitness - 45) * 0.005 : 0) },
  { id: 'exam_failure', gap: 200, rate: (s, t) => ((s.eduStage === 3 || s.inCollege) ? 0.24 * (1.25 - t.ambition) * (1.3 - s.knowledge / 100) + 0.02 : 0) },
  { id: 'drivers_license', once: true, rate: s => (s.y < 16.6 || s.y > 60 ? 0 : s.y < 24 ? 0.55 : 0.1), run(sim) { sim.s.license = true; } },
  { id: 'study_abroad', once: true, rate: s => (s.inCollege && s.day - s.collegeStart > 300 ? 0.07 + s.parentWealth * 0.0008 : 0), run(sim, rng, e) { e.place = sim.abroad(rng, 1); } },
  { id: 'college_enrollment', once: true, rate: (s, t) => (s.eduStage === 4 && s.y > 19 && s.y < 32 && !s.plannedCollege ? 0.008 + t.ambition * 0.02 : 0), run: (sim, rng) => sim.enroll(rng) },
  { id: 'college_dropout', rate: (s, t) => (s.inCollege ? 0.115 * (1.5 - t.ambition) * (s.stress > 48 ? 1.6 : 1) + (s.addiction ? 0.3 : 0) : 0),
    run(sim) { const s = sim.s; s.inCollege = false; s.eduStage = 4; s.collegeDropout = true; s.collegeStart = -1; if (s.housing === 1) s.housing = 0; } },

  // ── Career ───────────────────────────────────────────────────────────────────
  { id: 'first_job', once: true, rate: (s, t) => (s.eduStage < 4 || s.inCollege || s.everWorked || s.retired || s.y < 17.5 || s.day < s.busyUntil ? 0 : (1.2 + t.ambition * 1.2) * (s.eduStage === 6 ? 1.4 : 1) * (s.y > 45 ? 0.1 : 1)),
    run: (sim, rng) => sim.startJob(rng, 1) },
  { id: 'new_job', gap: 200,
    rate(s, t) {
      if (!s.everWorked || s.retired || s.inCollege || s.business || s.y > 68) return 0;
      return s.employed ? (s.y < 40 ? 0.075 : s.y < 55 ? 0.03 : 0.008) : (0.9 + t.ambition * 1.5) * (s.y > 55 ? 0.45 : 1) * (s.disabled ? 0.4 : 1) * (s.addiction ? 0.5 : 1);
    },
    run(sim, rng) { const s = sim.s; sim.startJob(rng, s.employed ? s.jobTier : Math.max(1, s.jobTier - (rng() < 0.45 ? 1 : 0)), s.jobCategory); } },
  { id: 'job_loss', gap: 120,
    rate: (s, t) => (!working(s) || s.business ? 0 : [0, 0.062, 0.045, 0.034, 0.03][s.jobTier] * (s.jobCategory === 1 || s.jobCategory === 4 ? 1.35 : 0.85) * (1.45 - t.ambition * 0.5 - t.resilience * 0.4) * (s.addiction ? 3 : 1) * (s.depressed ? 1.8 : 1) * s.jobLuck),
    run(sim) { sim.endJob(); } },
  { id: 'promotion', gap: 500,
    rate: (s, t) => (!working(s) || s.jobTier >= 4 || s.y > 63 ? 0 : [0, 0.15, 0.05, 0.008][s.jobTier] * (0.2 + 1.6 * t.ambition) * lean(t.conscientiousness, 0.5) * (s.eduStage === 6 ? 1.6 : 0.75) * (s.sick || s.depressed ? 0.6 : 1) * (0.75 + s.knowledge / 200)),
    run(sim) { const s = sim.s; s.jobTier++; sim.retitle(); } },
  { id: 'career_change', gap: 1500, rate: s => (working(s) && !s.business && s.y < 56 ? 0.012 + (since(s, ID.burnout) < 500 || since(s, ID.midlife_crisis) < 500 ? 0.15 : 0) : 0),
    run(sim, rng) { const s = sim.s; sim.startJob(rng, Math.max(1, s.jobTier - 1)); } },
  { id: 'burnout', gap: 1500, rate: (s, t) => (working(s) && s.stress > 42 ? (s.stress - 42) * 0.0042 * (1.3 - t.resilience * 0.6) : 0),
    run(sim, rng) { if (!sim.s.business && rng() < 0.25) sim.endJob(); } },
  { id: 'sabbatical', gap: 3000, rate: s => (working(s) && s.y > 28 && s.wealthLevel > 35 ? 0.006 + (since(s, ID.burnout) < 400 ? 0.25 : 0) : 0) },
  { id: 'award', gap: 900, rate: (s, t) => (working(s) ? [0, 0.003, 0.012, 0.03, 0.05][s.jobTier] * (0.6 + t.ambition * 0.8) * (s.jobCategory === 4 ? 1.6 : 1) : 0) },
  { id: 'big_project', gap: 1100, rate: s => (working(s) && s.jobTier >= 2 ? 0.07 : 0) },
  { id: 'start_business', gap: 2500, rate: (s, t) => (s.everWorked && !s.business && !s.retired && !s.inCollege && s.y > 22 && s.y < 60 ? 0.0015 + 0.014 * t.ambition * t.ambition : 0),
    run(sim, rng) { sim.startJob(rng, Math.max(2, sim.s.jobTier), sim.s.jobCategory); sim.s.business = true; } },
  { id: 'business_success', gap: 2500, rate: (s, t) => (s.business && since(s, ID.start_business) > 300 ? 0.02 + 0.07 * t.ambition : 0),
    run(sim) { sim.s.jobTier = Math.min(4, sim.s.jobTier + 1); sim.retitle(); } },
  { id: 'business_failure', rate: s => (s.business && since(s, ID.start_business) > 180 ? (since(s, ID.business_success) < 1e8 ? 0.02 : 0.11) : 0), run(sim) { sim.endJob(); } },
  { id: 'fired_scandal', gap: 3000, rate: s => (working(s) && !s.business && s.jobTier >= 2 ? 0.0013 * (s.karma < 45 ? 2.5 : 1) * (s.jobTier === 4 ? 2 : 1) * (since(s, ID.affair) < 500 ? 3 : 1) : 0), run(sim) { sim.endJob(); } },
  { id: 'union_strike', gap: 1500, rate: s => (working(s) && !s.business && (s.jobCategory === 1 || s.jobCategory === 3) && s.jobTier < 4 ? 0.014 : 0) },
  { id: 'retirement_party', once: true,
    rate(s) {
      if (s.y < 56 || s.retired || s.inCollege) return 0;
      const y = s.y;
      return (y < 60 ? 0.012 : y < 62 ? 0.05 : y < 65 ? 0.14 : y < 67 ? 0.7 : y < 71 ? 0.55 : 3)
        * (y < 65 && s.wealthLevel > 60 ? 1.7 : 1) * (y < 65 && (s.disabled || s.health < 45) ? 2.5 : 1) * (s.employed ? 1 : 1.4);
    },
    run(sim) { const s = sim.s; s.pension = 14 + s.peakIncome * 0.5; sim.endJob(); s.retired = true; } },

  // ── Social ───────────────────────────────────────────────────────────────────
  { id: 'gain_friend',
    rate(s, t) {
      const y = s.y;
      if (y < 3 || s.friendCount >= 30) return 0;
      const base = y < 6 ? 0.9 : y < 18 ? 1.35 : y < 26 ? 1.75 : y < 40 ? 0.85 : y < 60 ? 0.5 : 0.45;
      return 0.76 * base * (1.65 - 1.3 * t.introversion) * (1 - s.friendCount / 32) * (s.depressed ? 0.3 : 1) * (s.dementia ? 0.2 : 1) * (since(s, ID.move_city) < 500 ? 1.8 : 1);
    },
    run: (sim, rng) => sim.gainFriend(rng) },
  { id: 'lose_friend', rate: (s, t) => s.friendCount * (s.y < 30 ? 0.058 : 0.034) * (0.8 + t.introversion * 0.4), run: (sim, rng, e) => sim.loseFriend(rng, e) },
  { id: 'rekindled_friendship', gap: 700, rate: s => (s.y > 20 && s.lostFriends.length && !s.dementia ? 0.035 : 0), run: (sim, rng) => sim.rekindle(rng) },

  // ── Leisure and growth ───────────────────────────────────────────────────────
  { id: 'vacation_beach',     gap: 150, rate: s => (s.y < 2 ? 0 : s.active * (0.1 + s.wealthLevel * 0.0028) * inSeason(s, SUN)) },
  { id: 'vacation_mountains', gap: 150, rate: s => (s.y < 4 ? 0 : s.active * (0.06 + s.wealthLevel * 0.0018)) },
  { id: 'vacation_abroad',    gap: 200, rate: (s, t) => (s.y < 5 ? 0 : s.active * Math.max(0, s.wealthLevel - 18) * 0.0042 * lean(t.openness, 1.3)),
    run(sim, rng, e) { e.place = sim.abroad(rng, 0.68); } },
  { id: 'concert',       gap: 60, rate: s => (s.y < 13 ? 0 : s.active * (s.y < 35 ? 0.4 : 0.16)) },
  { id: 'festival',      gap: 200, rate: s => (s.y < 15 ? 0 : s.active * (s.y < 32 ? 0.25 : 0.05) * inSeason(s, MILD)) },
  { id: 'museum_visit',  gap: 60, rate: (s, t) => (s.y < 5 ? 0 : s.active * (0.06 + (s.knowledge + s.creativity) * 0.0013) * lean(t.openness, 0.8)) },
  { id: 'sports_match',  gap: 60, rate: s => (s.y < 6 ? 0 : s.active * 0.2) },
  { id: 'marathon',      gap: 300, rate: s => (s.y < 18 || s.y > 68 || s.disabled || s.chronicDisease && s.y > 55 ? 0 : s.fitness > 54 ? (skillIn(s, 4) > 30 ? 0.13 : 0.006) : 0) },
  { id: 'new_hobby',     gap: 800, rate: (s, t) => (s.y < 5 ? 0 : s.active * (s.hobby ? 0.075 * lean(t.openness, 1.4) : 0.8) * (s.retired ? 1.4 : 1)), run: (sim, rng, e) => sim.newHobby(rng, e) },
  { id: 'learn_instrument', once: true, rate: s => (s.y < 7 || s.y > 75 ? 0 : (s.y < 18 ? 0.022 : 0.004) * (has(s, 31) ? 2 : 1)),
    run(sim, rng, e) { const s = sim.s; e.hobby = has(s, 2) ? 2 : has(s, 30) ? 30 : rng() < 0.3 + s.wealthLevel * 0.004 ? 30 : 2; sim.takeUp(e.hobby, rng); } },
  { id: 'publish_book',  gap: 1100, rate: s => (s.y < 20 || s.dementia ? 0 : (s.creativity > 55 ? 0.0055 : 0) + (s.knowledge > 74 ? 0.004 : 0) + (skillIn(s, 33) > 55 ? 0.05 : 0) + (s.count[ID.publish_book] ? 0.05 : 0)) },
  { id: 'art_exhibit',   gap: 900, rate: s => (s.y < 16 || s.dementia ? 0 : (skillIn(s, 1) > 48 || skillIn(s, 8) > 48 || skillIn(s, 25) > 48 ? 0.045 : 0) + (s.jobCategory === 4 && s.employed ? 0.022 : 0) + (s.count[ID.art_exhibit] ? 0.03 : 0)) },
  { id: 'viral_moment',  gap: 1500, rate: s => (s.y < 12 ? 0 : (s.y < 40 ? 0.005 : 0.0018) * (1 + s.fame / 25)) },
  { id: 'volunteer_work', gap: 120, rate: (s, t) => (s.y < 14 ? 0 : s.active * (0.015 + Math.max(0, s.karma - 35) * 0.004) * lean(t.agreeableness, 1.1) * (s.retired ? 2 : 1)) },
  { id: 'volunteer_award', once: true, rate: s => (s.count[ID.volunteer_work] >= 4 ? 0.035 : 0) },
  { id: 'midlife_crisis', once: true, rate: s => (s.y < 38 || s.y > 56 ? 0 : 0.012 + (s.happiness < 55 ? 0.016 : 0)) },
  { id: 'spiritual_awakening', once: true, rate: s => (s.y < 18 ? 0 : 0.0035 + (since(s, ID.cancer_diagnosis) < 700 || since(s, ID.partner_death) < 700 ? 0.05 : 0)) },
  { id: 'lifelong_dream', once: true, rate: (s, t) => (s.y < 32 || s.wealthLevel < 28 ? 0 : s.active * (0.006 + t.ambition * 0.008) * (s.retired ? 2 : 1)) },

  // ── Season 2. ages: [from, to]. when(w, s): the event waits up to `span` days for weather that fits, or does not happen ──
  { id: 'learn_swim', once: true, ages: [9, 70], rate: s => (s.y < 16 ? 0.08 : 0.01) },
  { id: 'treehouse', once: true, ages: [6, 12.5], rate: (s, t) => 0.05 + t.openness * 0.05 },
  { id: 'lemonade_stand', gap: 600, ages: [6, 12.5], rate: (s, t) => 0.09 * inSeason(s, SUN) * lean(t.extraversion, 1) },
  { id: 'sleepover', gap: 250, ages: [7, 14], rate: (s, t) => (s.friendCount ? 0.32 * lean(t.extraversion, 1) : 0), run: (sim, rng, e) => { e.personId = pick(rng, sim.s.friends); } },
  { id: 'chickenpox', once: true, ages: [1.5, 13], rate: () => 0.1 },
  { id: 'broken_bone', gap: 700, ages: [3, 95], rate: s => (s.y < 16 ? 0.032 : s.y < 70 ? 0.0035 : 0.012) * (has(s, 15) || has(s, 16) || has(s, 36) || has(s, 18) ? 2.2 : 1) },
  { id: 'summer_camp', gap: 300, ages: [8, 15.5], rate: s => (s.warm || s.season === 2 ? 0.45 : 0) },
  { id: 'school_trip', gap: 250, ages: [7, 17.8], rate: s => (inSchool(s) && s.season !== 2 ? 0.33 : 0) },
  { id: 'spelling_bee', gap: 500, ages: [7.5, 13], rate: (s, t) => (inSchool(s) ? 0.035 + s.knowledge * 0.0012 : 0) },
  { id: 'got_glasses', once: true, ages: [6, 30], rate: s => (s.y < 17 ? 0.024 : 0.006) * (has(s, 5) || has(s, 11) ? 1.5 : 1) },
  { id: 'braces', once: true, ages: [10.5, 15], rate: () => 0.1 },
  { id: 'detention', gap: 150, ages: [10, 18], rate: (s, t) => (inSchool(s) ? 0.17 * lean(t.conscientiousness, -1.6) : 0) },
  { id: 'first_snow', once: true, ages: [1.3, 60], span: 9, rate: s => (s.season !== 0 ? 0 : s.climate.snow > 0.2 ? 7 : 0.25), when: w => w.kind === 'snow' || w.snowDepth > 4 },
  { id: 'learn_to_cook', once: true, ages: [13, 60], rate: s => (s.leftNest ? 0.22 : 0.05) * (s.y > 35 ? 0.4 : 1), run: (sim, rng, e) => { e.dish = pick(rng, DISHES); } },
  { id: 'all_nighter', gap: 110, ages: [17, 40], rate: (s, t) => (s.inCollege ? 0.6 * lean(t.conscientiousness, -0.9) : 0) },
  { id: 'student_protest', gap: 400, ages: [16, 32], rate: (s, t) => (s.inCollege ? 0.12 * lean(t.openness, 1.2) : s.eduStage === 3 ? 0.02 : 0) },
  { id: 'internship', gap: 350, ages: [18, 34], rate: (s, t) => (s.inCollege ? 0.17 * lean(t.conscientiousness, 0.9) : 0) },
  { id: 'roommate_trouble', gap: 240, ages: [18, 34], rate: (s, t) => (s.housing === 1 ? 0.3 : s.housing === 2 && !s.partner ? 0.07 : 0) * lean(t.agreeableness, -0.9) },
  { id: 'blind_date', gap: 200, ages: [19, 66], rate: s => (!s.inRelationship && !s.solo ? (s.y < 45 ? 0.16 : 0.05) : 0) },
  { id: 'move_in_together', gap: 300, ages: [19, 85], rate: s => (s.inRelationship && !s.married && s.leftNest && s.housing >= 2 && s.housing < 5 && s.partner.sharesHome === undefined && s.day - s.relStart > 200 ? 0.65 : 0),
    run(sim, rng, e) { sim.s.partner.sharesHome = sim.d; e.personId = sim.s.partnerId; } },
  { id: 'ran_into_ex', gap: 500, ages: [17, 80], rate: s => (s.ex ? 0.045 * s.active : 0),
    run(sim, rng, e) { e.personId = sim.s.ex; } },
  { id: 'surprise_party', gap: 1200, ages: [6, 90], rate: s => Math.min(s.friendCount, 14) * 0.0035 },
  { id: 'wedding_guest', gap: 160, ages: [4, 88], rate: s => (s.y < 20 ? 0.04 : s.y < 38 ? 0.05 + s.friendCount * 0.018 : 0.05) * s.active * inSeason(s, MILD),
    run(sim, rng, e) { const who = sim.s.friends.filter(id => { const a = (sim.d - sim.people.get(id).birthDay) / YEAR; return a > 21 && a < 60; }); if (who.length) e.personId = pick(rng, who); } },
  { id: 'new_neighbour', gap: 400, ages: [4, 95], rate: s => (s.housing === 5 ? 0 : 0.055) },
  { id: 'neighbour_feud', gap: 1200, ages: [24, 88], rate: (s, t) => (s.housing >= 2 && s.housing < 5 ? 0.011 * lean(t.agreeableness, -1.6) : 0) },
  { id: 'favourite_cafe_closes', gap: 2500, ages: [16, 90], rate: s => 0.015 * s.active },
  { id: 'child_sick', gap: 200, ages: [18, 70], rate: s => (s.kidSmall ? 0.33 : 0), run: (sim, rng, e) => { e.personId = sim.s.kidSmall; } },
  { id: 'child_in_trouble', gap: 500, ages: [28, 80], rate: s => (s.kidTeen ? 0.085 * (s.familyBond < 55 ? 1.6 : 1) * (s.divorceCount ? 1.3 : 1) : 0), run: (sim, rng, e) => { e.personId = sim.s.kidTeen; } },
  { id: 'parent_moves_in', once: true, ages: [32, 76], rate: s => (s.oldParent && s.housing >= 3 && s.housing < 5 ? 0.028 * (s.familyBond / 60) : 0),
    run(sim, rng, e) { e.personId = sim.s.oldParent; sim.people.get(e.personId).livesInSince = sim.d; } },
  { id: 'grandchild_visit', gap: 130, ages: [40, 100], rate: s => (s.kidGrand ? 0.45 * (s.familyBond / 65) : 0), run: (sim, rng, e) => { e.personId = sim.s.kidGrand; } },
  { id: 'lost_pet', gap: 700, ages: [3, 90], rate: s => (s.pet === 1 || s.pet === 2 ? 0.05 : 0), run: (sim, rng, e) => sim.losePet(rng, e) },

  { id: 'job_interview', gap: 90, ages: [18, 66], rate: s => (s.retired || s.inCollege || s.eduStage < 4 || s.business ? 0 : s.employed ? 0.035 : 0.75) },
  { id: 'remote_work', gap: 3000, ages: [20, 66], rate: s => (working(s) && (s.jobCategory === 2 || s.jobCategory === 4) ? 0.024 : 0) },
  { id: 'pay_cut', gap: 1200, ages: [20, 66], rate: s => (working(s) && !s.business ? 0.014 : 0), run(sim) { const s = sim.s; s.incomeLevel *= 0.87; s.payLuck = Math.max(0, s.payLuck - 0.25); sim.retitle(); } },
  { id: 'coworker_farewell', gap: 300, ages: [18, 70], rate: s => (working(s) && s.leaver ? 0.075 : 0),
    run(sim, rng, e) { const s = sim.s; e.personId = s.leaver; s.coworkers = s.coworkers.filter(id => id !== e.personId); sim.people.get(e.personId).leftOnDay = sim.d; } },
  { id: 'patent', gap: 1500, ages: [23, 80], rate: (s, t) => (s.knowledge < 52 ? 0 : (working(s) && (s.jobCategory === 2 || s.jobCategory === 3) ? 0.0028 : 0.0006) * lean(t.openness, 1.4)) },
  { id: 'keynote', gap: 900, ages: [26, 72], rate: (s, t) => (working(s) && s.jobTier >= 3 ? 0.035 * lean(t.extraversion, 1) : 0) + (s.fame > 25 ? 0.03 : 0) },
  { id: 'mentor_someone', gap: 2200, ages: [34, 80], rate: (s, t) => (s.jobTier >= 3 || s.hobbySkill > 75 ? 0.027 * lean(t.agreeableness, 1) : 0) },
  { id: 'found_money', gap: 700, ages: [5, 95], rate: () => 0.024 },
  { id: 'lost_wallet', gap: 700, ages: [15, 92], rate: (s, t) => 0.028 * lean(t.conscientiousness, -1.3) },

  { id: 'home_renovation', gap: 1500, ages: [24, 82], rate: s => (s.housing === 3 || s.housing === 4 ? 0.045 * (s.wealthLevel > 35 ? 1 : 0.4) * (has(s, 10) ? 1.6 : 1) : 0) },
  { id: 'car_breakdown', gap: 500, ages: [18, 86], rate: s => (s.count[ID.buy_car] ? 0.04 + Math.min(0.05, since(s, ID.buy_car) / YEAR * 0.006) : 0), run: (sim, rng, e) => { e.vehicle = sim.car; } },
  { id: 'road_trip', gap: 260, ages: [17, 80], rate: (s, t) => (s.license ? 0.1 * s.active * lean(t.openness, 1.1) * inSeason(s, MILD) : 0), run: (sim, rng, e) => { e.place = pick(rng, PLACES); if (sim.car) e.vehicle = sim.car; } },
  { id: 'camping_disaster', gap: 1200, ages: [5, 72], span: 6, rate: (s, t) => (s.season === 0 && !s.warm ? 0 : 0.032 * s.active * (has(s, 21) ? 2.5 : 1) * lean(t.openness, 0.7)), when: w => w.kind === 'rain' || w.storm },
  { id: 'cruise', gap: 1500, ages: [28, 88], rate: s => (s.wealthLevel > 42 ? 0.018 * s.active * (s.y > 58 ? 2.4 : 1) : 0), run: (sim, rng, e) => { e.place = sim.abroad(rng, 0.8); } },
  { id: 'ski_trip', gap: 300, ages: [6, 70], rate: s => (s.disabled || s.wealthLevel < 34 ? 0 : 0.05 * s.active * ICE[s.season] * (has(s, 16) ? 4 : 1) * (s.climate.snow > 0.9 ? 1.4 : 0.6)), run: (sim, rng, e) => { e.place = pick(rng, PEAKS); } },
  { id: 'tattoo', gap: 1200, ages: [17.5, 62], rate: (s, t) => (s.y < 32 ? 0.022 : 0.005) * lean(t.openness, 1.5) },
  { id: 'bad_haircut', gap: 900, ages: [7, 80], rate: s => (s.y < 20 ? 0.045 : 0.011) },
  { id: 'night_class', gap: 700, ages: [20, 82], rate: (s, t) => 0.022 * s.active * lean(t.openness, 1.5) * (s.retired ? 1.6 : 1), run: (sim, rng, e) => { e.subject = rng() < 0.4 ? CLASSES[0] : pick(rng, CLASSES); if (e.subject === CLASSES[0]) sim.s.studying = sim.d; } },
  { id: 'language_learned', gap: 2500, ages: [12, 85], rate: (s, t) => (s.dementia ? 0 : 0.0028 * lean(t.openness, 1.5) + (s.day - s.studying < 900 ? 0.3 : 0) + (s.day - s.last[ID.study_abroad] < 500 ? 0.25 : 0)),
    run(sim, rng, e) { sim.s.studying = -1e9; e.language = sim.newOne(rng, LANGUAGES, 'languages'); } },

  { id: 'garden_prize', gap: 700, ages: [26, 94], rate: s => (skillIn(s, 3) > 55 && (s.warm || s.season === 2 || s.season === 3) ? 0.13 : 0), run: (sim, rng, e) => { e.hobby = 3; } },
  { id: 'cooking_contest', gap: 700, ages: [14, 88], rate: s => (s.cooking > 52 ? 0.03 : 0) + (skillIn(s, 9) > 45 || skillIn(s, 29) > 45 ? 0.07 : 0),
    run(sim, rng, e) { e.dish = pick(rng, DISHES); e.rank = 1 + Math.floor(rng() * 12 * (1.25 - sim.s.cooking / 100)); } },
  { id: 'chess_tournament', gap: 330, ages: [8, 94], rate: s => (skillIn(s, 6) > 30 ? 0.24 : 0),
    run(sim, rng, e) { e.hobby = 6; e.rank = 1 + Math.floor(rng() * 24 * (1.12 - skillIn(sim.s, 6) / 100)); if (e.rank === 1) sim.s.chessWins++; } },
  { id: 'collection_complete', gap: 3000, ages: [10, 98], rate: s => (skillIn(s, 34) > 58 ? 0.09 : 0), run: (sim, rng, e) => { e.hobby = 34; e.things = sim.collects; } },
  { id: 'record_release', gap: 1100, ages: [16, 78], rate: s => (Math.max(skillIn(s, 2), skillIn(s, 30), skillIn(s, 31)) > 58 ? 0.032 : 0) + (working(s) && s.jobCategory === 4 && s.creativity > 60 ? 0.004 : 0),
    run(sim, rng, e) { const s = sim.s, h = [2, 30, 31].find(h => skillIn(s, h) > 58); if (h) e.hobby = h; } },
  { id: 'big_catch', gap: 500, ages: [8, 88], rate: s => (skillIn(s, 7) > 22 ? 0.17 : 0), run: (sim, rng, e) => { e.hobby = 7; e.kilos = 4 + Math.round(rng() * rng() * 34); } },
  { id: 'summit_reached', gap: 420, ages: [12, 74], rate: s => (s.disabled || s.fitness < 40 ? 0 : (skillIn(s, 21) > 35 || skillIn(s, 15) > 35 ? 0.16 : 0.0035) * inSeason(s, MILD)), run: (sim, rng, e) => { e.place = sim.newOne(rng, PEAKS, 'peaks'); } },
  { id: 'goal_dropped', gap: 200, rate: (s, t) => (s.goalAge > 2.5 ? 0.017 * lean(t.conscientiousness, -1.1) * (s.goalAge > 12 ? 1.8 : 1) * (s.depressed ? 2 : 1) : 0), run: (sim, rng, e) => sim.dropGoal(rng, e) },

  { id: 'food_poisoning', gap: 900, ages: [3, 95], rate: s => 0.024 * (s.warm || s.season === 2 ? 1.4 : 0.85) * (1.2 - s.cooking / 250) },
  { id: 'kidney_stone', gap: 1500, ages: [28, 80], rate: s => 0.0038 * (s.sex ? 1.3 : 0.8) },
  { id: 'hearing_aid', once: true, ages: [58, 100], rate: s => (s.y < 70 ? 0.014 : 0.035) },
  { id: 'hip_replacement', once: true, ages: [58, 94], rate: s => 0.011 * (s.y > 72 ? 1.4 : 1) },
  { id: 'heatwave', gap: 500, ages: [2, 100], span: 7, rate: s => (s.season === 2 || s.warm ? 0.24 * s.climate.heat : 0), when: (w, s) => w.hi >= s.climate.hot },
  { id: 'big_storm', gap: 500, ages: [2, 100], span: 10, rate: s => (s.season === 0 && !s.warm ? 0 : 0.11), when: w => w.storm },
  { id: 'snowed_in', gap: 600, ages: [2, 100], span: 7, rate: s => (s.season === 0 && s.climate.snow >= 1 ? 0.24 * Math.min(1.7, s.climate.snow) : 0), when: w => w.snowDepth > 24 },
  { id: 'eclipse', gap: 3000, ages: [4, 100], rate: () => 0.013 },
  { id: 'northern_lights', gap: 1500, ages: [4, 95], span: 6, rate: s => (s.season === 2 ? 0 : (s.climate === CLIMATE.nordic ? 0.05 : 0.0045) * nights(s)), when: w => w.kind === 'clear' },
  { id: 'meteor_shower', gap: 800, ages: [5, 95], span: 6, rate: s => (0.02 + (has(s, 23) ? 0.2 : 0)) * nights(s), when: w => w.kind === 'clear' },
  { id: 'blood_donation', gap: 200, ages: [18, 66], rate: (s, t) => (s.sick || s.chronicDisease || s.cancer ? 0 : 0.055 * lean(t.agreeableness, 1.5)) },
  { id: 'rescue', gap: 3000, ages: [12, 78], rate: (s, t) => 0.0022 * s.active * lean(t.agreeableness, 0.8) * (has(s, 14) || has(s, 19) ? 3 : 1) },
  { id: 'old_letter_found', gap: 2500, ages: [38, 96], rate: () => 0.011, run(sim, rng, e) { const p = pick(rng, [...sim.people.values()].filter(p => p.deathDay <= sim.d && p.deathDay > 0 && !p.species)); if (p) e.from = p.id; } },
  { id: 'memoir', once: true, ages: [60, 96], rate: s => (s.dementia ? 0 : 0.0035 + (skillIn(s, 33) > 40 ? 0.05 : 0) + (s.fame > 20 ? 0.03 : 0)) },
  // ── Season 3 ─────────────────────────────────────────────────────────────────
  { id: 'home_alone', once: true, ages: [9, 13.5], rate: () => 0.55 },
  { id: 'paper_round', once: true, ages: [12.5, 17.5], rate: (s, t) => 0.11 * lean(t.conscientiousness, 1) },
  { id: 'favourite_teacher', once: true, ages: [7, 17.8], rate: (s, t) => (inSchool(s) ? 0.06 * lean(t.openness, 1) : 0) },
  { id: 'school_dance', gap: 500, ages: [12.4, 17], rate: (s, t) => (inSchool(s) ? 0.16 * lean(t.extraversion, 0.9) : 0) },
  { id: 'best_friend', once: true, ages: [5, 14], rate: s => (s.friends.length ? 0.16 : 0), run: (sim, rng, e) => { e.personId = pick(rng, sim.s.friends); } },
  { id: 'friend_quarrel', gap: 700, ages: [10, 85], rate: (s, t) => (s.friends.length ? 0.045 * lean(t.agreeableness, -1.2) : 0), run: (sim, rng, e) => { e.personId = pick(rng, sim.s.friends); } },
  { id: 'sibling_fallout', gap: 4000, ages: [18, 80], rate: (s, t) => (s.sib && !s.feudSib ? 0.012 * lean(t.agreeableness, -1.2) * (s.familyBond < 55 ? 1.6 : 1) * (tieOn(s.kept.sim.people.get(s.sib), s.day) < GRUDGE ? 12 : 1) : 0), run(sim, rng, e) { const p = sim.people.get(sim.s.sib), w = tieOn(p, sim.d) < GRUDGE && tieWhy(p, sim.d); e.personId = sim.s.feudSib = p.id; if (w) e.why = { id: w.id, day: w.day, personId: p.id }; } },
  { id: 'sibling_peace', gap: 300, ages: [18, 100], rate: s => (s.feudSib && since(s, ID.sibling_fallout) > 200 ? (since(s, ID.empty_chair) < 1500 ? 0.45 : 0.22) : 0), run: (sim, rng, e) => { e.personId = sim.s.feudSib; sim.s.feudSib = null; } },
  { id: 'parent_care', gap: 900, ages: [38, 78], rate: s => (s.oldParent ? 0.12 * (s.familyBond / 60) : 0), run: (sim, rng, e) => { e.personId = sim.s.oldParent; } },
  { id: 'street_party', gap: 1500, ages: [4, 95], rate: s => (s.housing === 5 ? 0 : 0.03 * inSeason(s, MILD)) },
  { id: 'proposal_rejected', gap: 2500, ages: [21, 60], rate: s => (s.inRelationship && !s.married && !s.engaged && s.day - s.relStart > 250 ? 0.035 : 0), run: (sim, rng, e) => { e.personId = sim.s.partnerId; } },
  { id: 'bad_boss', gap: 1800, ages: [18, 66], rate: s => (working(s) && !s.business && s.jobTier < 4 ? 0.04 : 0) },
  { id: 'business_trip', gap: 400, ages: [22, 66], rate: s => (working(s) && s.jobTier >= 2 && s.jobCategory !== 3 ? 0.13 * s.active : 0), run: (sim, rng, e) => { e.place = pick(rng, PLACES); } },
  { id: 'reply_all', once: true, ages: [20, 66], rate: s => (working(s) && s.jobCategory === 2 ? 0.02 : 0) },
  { id: 'first_vote', once: true, ages: [18, 27], rate: () => 0.4 },
  { id: 'stops_driving', once: true, ages: [73, 97], rate: s => (s.license ? 0.05 + Math.max(0, s.y - 78) * 0.03 + (s.dementia ? 0.6 : 0) : 0), run(sim) { sim.s.license = false; } },
  { id: 'wisdom_teeth', once: true, ages: [17, 29], rate: () => 0.055 },
  { id: 'locked_out', gap: 1500, ages: [12, 92], rate: (s, t) => (s.housing === 5 ? 0 : 0.03 * lean(t.conscientiousness, -1.2)) },
  { id: 'stuck_in_lift', once: true, ages: [6, 88], rate: () => 0.006 },
  { id: 'seen_that_extra', once: true, ages: [5, 100], rate: () => 0.0003 },
  { id: 'rain_only_here',  once: true, ages: [4, 100], rate: () => 0.0003 },
  { id: 'sky_tear',        once: true, ages: [5, 100], rate: () => 0.0003 },
  ...ADVENTURES.filter(a => !a.is.has('story')).map(adventure),

  // ── Between people, and things that outlive us (stories.js) ──────────────────
  { id: 'helped_through', gap: 1000, ages: [13, 95], rate: s => (s.friends.length && s.happiness < 50 && !s.dementia ? 0.3 : 0), run: (sim, rng, e) => { const p = sim.closest(rng); e.personId = p.id; sim.s.kept.owes.push({ id: p.id, day: sim.d }); } },
  { id: 'favour_returned', gap: 400, ages: [14, 95], rate: s => (s.kept.sim.owed() ? 0.22 * s.active : 0), run(sim, rng, e) { const o = sim.owed(); e.personId = o.id; e.why = { id: 'helped_through', day: o.day, personId: o.id }; sim.s.kept.owes.splice(sim.s.kept.owes.indexOf(o), 1); } },
  { id: 'money_lent', gap: 2500, ages: [21, 80], rate: (s, t) => (s.friends.length && s.wealthLevel > 36 && !s.dementia ? 0.022 * lean(t.agreeableness, 0.8) : 0), run(sim, rng, e) {
    const s = sim.s, p = sim.people.get(pick(rng, s.friends)), on = sim.d, back = rng() < 0.6; e.personId = p.id;
    sim.at(on + 200 + rng() * 1100, () => { if (s.friends.includes(p.id) && !s.dementia) sim.log(back ? 'money_back' : 'money_gone', p.id, { why: { id: 'money_lent', day: on, personId: p.id } }); });
  } },
  { id: 'made_up', gap: 300, ages: [12, 96], rate: (s, t) => (s.kept.sour && s.friends.includes(s.kept.sour) && !s.dementia ? 0.2 * lean(t.agreeableness, 1.2) : 0), run(sim, rng, e) { const p = sim.people.get(sim.s.kept.sour), w = tieWhy(p, sim.d); e.personId = p.id; if (w) e.why = { id: w.id, day: w.day, personId: p.id }; } },
  { id: 'heirloom_lost', gap: 2500, ages: [8, 97], rate: (s, t) => (s.kept.held.length ? 0.016 * lean(t.conscientiousness, -1) * (since(s, ID.move_city) < 200 ? 6 : 1) : 0), run: (sim, rng, e) => sim.loseThing(pick(rng, sim.s.kept.held), e) },
  { id: 'heirloom_found', gap: 300, ages: [9, 98], rate: s => (s.kept.missing.length && s.day - s.kept.missing[0].lostOn > 400 ? 0.06 : 0), run: (sim, rng, e) => sim.findThing(e) },
  { id: 'heirloom_found_by', gap: 300, ages: [45, 99], rate: s => (s.kept.missing.length && s.day - s.kept.missing[0].lostOn > 400 && s.kept.sim.somebody('grandchild') ? 0.16 : 0), run(sim, rng, e) { const p = sim.somebody('grandchild'); if (!p) return sim.undo(e); e.personId = p.id; sim.findThing(e); } },
  { id: 'heirloom_mended', once: true, ages: [16, 96], rate: s => (s.kept.held.some(x => !x.made) ? 0.02 : 0), run(sim, rng, e) { const x = sim.s.kept.held.find(x => !x.made); sim.thing(e, x, `repaired, when ${sim.name.first} was ${Math.floor(sim.s.y)}`, 'star'); } },
  { id: 'heirloom_passed', gap: 500, ages: [58, 99], rate: s => (s.kept.held.length && s.numChildren && !s.dementia ? 0.035 + Math.max(0, s.y - 70) * 0.006 : 0), run: (sim, rng, e) => sim.passOn(e, 'heir') },
  { id: 'heirloom_passed_on', gap: 500, ages: [60, 99], rate: s => (s.kept.held.length && !s.dementia && s.kept.sim.somebody('grandchild') ? 0.03 + Math.max(0, s.y - 70) * 0.005 : 0), run: (sim, rng, e) => sim.passOn(e, 'grandchild') },
].map(h => ({ id: h.id, idx: ID[h.id], once: !!h.once, gap: h.gap || 0, rate: h.rate, run: h.run || null, when: h.when || null, span: h.span || 0, calm: !!h.calm, from: (h.ages ?? AGES[h.id])?.[0] ?? 0, to: (h.ages ?? AGES[h.id])?.[1] ?? 200 }));
const H_IDX = Int32Array.from(HAZARDS, h => h.idx), H_ONCE = Uint8Array.from(HAZARDS, h => +h.once), H_GAP = Float64Array.from(HAZARDS, h => h.gap), H_FROM = Float64Array.from(HAZARDS, h => h.from), H_TO = Float64Array.from(HAZARDS, h => h.to), RATES = HAZARDS.map(h => h.rate);
const HAZARD_OF = Object.fromEntries(HAZARDS.map((h, i) => [h.id, i]));
// What belongs to a theme: nobody who is afraid of water goes sailing by chance. Getting over it, and what left the mark, are not part of it.
const SPOTS = Object.fromEntries(ADVENTURES.map(a => [a.id, a.scenes.map(x => x.location)])), FREE = new Set(ADVENTURES.filter(a => a.over || a.is.has('story')).map(a => a.id));
const THEME_OF = Object.fromEntries(Object.keys(THEMES).map(k => [k, HAZARDS.flatMap((h, i) => (!FREE.has(h.id) && (inTheme(k, h.id) || (SPOTS[h.id] || []).some(l => inTheme(k, '', l))) ? [i] : []))]));
const AFTER = Object.fromEntries(ADVENTURES.filter(a => a.after).map(a => [a.id, a.after.id])), OVER = Object.fromEntries(ADVENTURES.filter(a => a.over).map(a => [a.id, a.over]));
const GOOD_TIMES = Object.fromEntries(Object.keys(GRIEF).map(k => [k, new Set(THEME_OF[k].map(i => HAZARDS[i].id).filter(id => INFO[id][3] > 0))]));

// ─── SIMULATION ───────────────────────────────────────────────────────────────

const REFRESH = 16;                // days between re-evaluations of rates and equilibria
const END_OF_SHOW = DAYS - 1;      // nobody outlives the cap
const PET_YEARS = { dog: [9, 15], cat: [11, 18], rabbit: [6, 10], hamster: [2, 3.5], parrot: [18, 40], tortoise: [40, 80] };

/** Weighted choice; weights must not all be 0. */
function weighted(rng, list, weight) {
  let u = rng() * list.reduce((a, x) => a + weight(x), 0);
  return list.find(x => (u -= weight(x)) < 0) ?? list.at(-1);
}

// What an event brings with it later.
const mourn = years => (sim, e) => {
  if (e.attended === false) return; const p = sim.people.get(e.personId);
  sim.at(sim.d + (/^(child|partner|spouse)/.test(p.role) ? 5 : 4), () => sim.log('funeral', p.id));
  for (const n of years(p)) sim.at(sim.d + Math.round(n * YEAR), () => { if (!sim.s.dementia) sim.log('remembrance', p.id, { years: n }); });
};
const THEN = {
  family_member_death: mourn(p => (p.role === 'mother' || p.role === 'father' ? [1] : [])), child_death: mourn(() => [1, 2, 5, 10, 20]), partner_death: mourn(() => [1, 5]), friend_death: mourn(() => []),
  marry(sim, e) {
    const s = sim.s, id = e.personId, on = sim.d, r = makeNpcRng(sim.people.get(id).seed ^ 0x51ce11), still = fn => () => { if (s.married && s.partnerId === id) fn(); };
    if (s.wealthLevel > 20 && s.y < 75 && r() < 0.72) sim.at(on + 3, still(() => sim.log('honeymoon', id, { place: sim.abroad(r, 0.7) })));
    sim.at(on + 25 * YEAR, still(() => sim.log('silver_wedding', id))); sim.at(on + 50 * YEAR, still(() => sim.log('golden_wedding', id)));
  },
  // Not everybody comes to a funeral, and that is remembered.
  funeral(sim, e) {
    const s = sim.s, dead = sim.people.get(e.personId), r = makeNpcRng(dead.seed ^ 0x7c0a7); if (!/^(mother|father|partner|spouse|child)/.test(dead.role) || s.y < 16 || !s.friends.length || r() > 0.3) return;
    const p = sim.people.get([...s.friends].sort((a, b) => tieOn(sim.people.get(a), sim.d) - tieOn(sim.people.get(b), sim.d))[0]), on = sim.d;
    sim.at(on + 9, () => { if (s.friends.includes(p.id)) sim.log('not_at_funeral', p.id, { why: { id: dead.role.startsWith('child') ? 'child_death' : /^(partner|spouse)/.test(dead.role) ? 'partner_death' : 'family_member_death', day: dead.deathDay, personId: dead.id } }); });
  },
  retirement_party(sim) { sim.at(sim.d + 7 - sim.d % 7, () => { if (sim.s.retired) sim.log('first_day_retired'); }); },
};

class Life {
  constructor(masterSeed, who = {}) {
    this.seed = masterSeed; this.who = who;
    const tr = makeRng(masterSeed, -1);
    this.traits = {
      sex: tr() < 0.5 ? 0 : 1,  // 0=female 1=male; a given name decides it (see names.js)
      introversion: tr(), ambition: tr(), resilience: tr(), baseHealth: tr(),
    };
    if (who.sex != null) this.traits.sex = who.sex;
    // Big five. Two of them lean on the older traits; all stay spread over 0..1.
    const t = this.traits, lean = (u, x, k) => clamp(0.5 + (u - 0.5) * (1.1 - k * 0.5) + (x - 0.5) * k, 0, 1);
    t.openness = tr(); t.conscientiousness = lean(tr(), t.ambition, 0.35); t.extraversion = 1 - t.introversion;
    t.agreeableness = tr(); t.neuroticism = lean(tr(), 1 - t.resilience, 0.55);
    this.born = { ...t };          // what happens changes `traits`; this is how it began
    this.marks = []; this.heirlooms = [];
    this.fresh = [];               // today's entries, whose consequences are still to come (see settle)
    this.felt = []; this.weight = null;      // what weighed on the star lately: the causes of what follows
    this.drawn = new Float64Array(HAZARDS.length).fill(1);   // marks make some things unlikely, and others dear
    this.people = new Map();
    this.buf = new Float32Array(DAYS * FIELDS);
    this.eventLog = new Map();
    this.jobs = [];
    this.career = null;            // entry of CAREERS
    this.goals = [];
    this.quirks = [];
    this.household = [];           // parents and siblings, born or not
    this.terminal = false;         // dying: nothing else happens any more
    this.agenda = new Map();       // day → [fn]
    this.busy = new Uint8Array(DAYS + 1);          // 1 on days that have an agenda
    this.usedNames = new Set();
    this.d = 0;
    this.deathDay = -1;
    this.causeOfDeath = null;
    this.dirty = true;
    this.cum = new Float64Array(HAZARDS.length);   // running total of daily hazard
    this.live = new Int32Array(HAZARDS.length);    // index into HAZARDS for each entry of cum
    this.boost = new Float64Array(HAZARDS.length).fill(1);   // goals raise some hazards
    this.near = [];                // hazards that are possible at the present age (see refreshHazards)
    this.nearAge = -1;
    this.open = [];                // goals being pursued: { goal: entry of life.goals, def: entry of GOALS }
    this.seen = { countries: [], peaks: [], languages: [] };
    this.car = null;
    this.climate = climateOf(masterSeed);
    this.birthDoy = birthDoy(masterSeed);
    this.skills = {};              // hobby → { skill, day } for hobbies laid aside
    this.miles = {};               // hobby → milestones passed
    this.kidList = []; this.grandList = [];

    const plan = makeRng(masterSeed, -3);
    this.s = this.initialState(plan);
    this.places = [{ day: 0, name: pick(plan, PLACES) }];
    this.generateFamily();
    this.planChildhood(plan);
    this.planDepth(makeRng(masterSeed, -4));
    this.planFamily(makeRng(masterSeed, -6));
    this.planHeirloom(makeRng(masterSeed, -7));
  }

  initialState(plan) {
    const kids = plan();
    // Parents' wealth: bell-shaped 0–100 with a mild upper tail.
    const parentWealth = clamp(14 + (plan() + plan() + plan()) * 20 + (plan() < 0.07 ? 25 : 0), 5, 98);
    return {
      day: 0, y: 0, sex: this.traits.sex, alive: true,
      health: 78 + this.traits.baseHealth * 18, sick: false, disabled: false, chronicDisease: false, cancer: false, dementia: false,
      depressed: false, depressedUntil: 0, acuteUntil: -1, acuteCause: null, addiction: false,
      eduStage: 0, inCollege: false, collegeDropout: false, collegeStart: -1, plannedCollege: false, busyUntil: 0,
      employed: false, everWorked: false, business: false, jobTier: 0, jobCategory: 0, incomeLevel: 0, incomeTarget: 0, peakIncome: 0,
      pension: 12, retired: false,
      inRelationship: false, partner: null, partnerId: null, relStart: 0, engaged: false, married: false, marriedOn: 0,
      everDivorced: false, divorceCount: 0, widowed: false, partnerIncome: 0,
      numChildren: 0, numBorn: 0, lastBirth: 0, grandchildren: 0, kin: 0,
      friendCount: 0, loneliness: 22, wealthLevel: parentWealth, debtLevel: 0, parentWealth,
      happiness: 66, stress: 10, fitness: 45, fame: 0, knowledge: 0, creativity: 8, karma: 50,
      housing: 0, pet: 0, petId: null, countriesVisited: 0, hobby: 0, hobby2: 0, hobbySkill: 0, cooking: 0, familyBond: 78, purpose: 50, license: false, active: 1,
      leftNest: false, scholar: false, payLuck: 0.5, kWealth: 0.002, kDebt: 0,
      friends: [], lostFriends: [], coworkers: [],
      // Lifelong leanings that are not among the public traits
      desiredKids: kids < 0.07 ? 0 : kids < 0.17 ? 1 : kids < 0.56 ? 2 : kids < 0.84 ? 3 : 4,
      solo: plan() < 0.15, sameSex: plan() < 0.05, talent: plan(), kindness: (plan() + this.traits.agreeableness) / 2, jobLuck: 0.08 + plan() ** 2 * 3, luck: plan(),
      climate: CLIMATE[this.climate.id], warm: this.climate.id === 'desert' || this.climate.id === 'tropical', season: 0,
      skill2: 0, skill2Day: 0, tired: 0, tired2: 0, chessWins: 0, studying: -1e9, goalAge: 0, goalBase: {}, exes: [], cookJob: false,
      kidSmall: null, kidTeen: null, kidGrand: null, oldParent: null, ex: null, leaver: null,
      seed: this.seed, tastes: {}, hurt: -1e9, count: new Int32Array(N_IDS), last: new Float64Array(N_IDS).fill(-1e9),
      hazard: { birth: 0, accident: 0, addiction: 0, cancer: 0, acute: 0, natural: 0 },
      eq: { fitness: 45, health: 80, stress: 10, lonely: 22, happy: 66, knowledge: 0, creativity: 10, karma: 50, wealth: parentWealth, skill: 0, cooking: 0, bond: 78, purpose: 50 },
      kept: { sim: this, fear: {}, grief: {}, owes: [], sour: null, held: [], missing: [] },      // stories.js; one field, because a state with more than 128 of them is twice as slow
      nextFriend: 0, nextPartner: 0, nextSpouse: 0, nextCoworker: 0, nextPet: 0, nextGrandchild: 0, nextGreat: 0, sib: null, feudSib: null,
    };
  }

  // ── Bookkeeping ─────────────────────────────────────────────────────────────

  add(key, delta) { this.s[key] = clamp(this.s[key] + delta, 0, 100); if (this.weight?.day === this.d && key in this.weight) this.weight[key] += delta; }

  at(day, fn) {
    day = Math.max(Math.round(day), this.d + 1);
    if (day >= END_OF_SHOW) return;
    const list = this.agenda.get(day);
    if (list) list.push(fn); else { this.agenda.set(day, [fn]); this.busy[day] = 1; }
  }

  /** Log an event today and apply its effects. */
  log(id, personId, extra) {
    const s = this.s, entry = { id };
    if (personId) entry.personId = personId;
    const why = this.causeOf(id); if (why) entry.why = why;
    if (extra) Object.assign(entry, extra);
    this.fresh.push(entry); this.weight = { id, day: this.d, entry, happiness: 0, stress: 0 }; this.felt.push(this.weight);
    const list = this.eventLog.get(this.d);
    if (list) list.push(entry); else this.eventLog.set(this.d, [entry]);
    s.count[ID[id]]++;
    s.last[ID[id]] = this.d; if (HURTS.has(id)) s.hurt = this.d;
    const fx = FX[id];
    if (fx) for (let i = 0; i < fx.length; i += 2) { s[fx[i]] = clamp(s[fx[i]] + fx[i + 1], 0, 100); if (fx[i] in this.weight) this.weight[fx[i]] += fx[i + 1]; }
    this.dirty = true;
    THEN[id]?.(this, entry);
    return entry;
  }

  /** Attach a person to the entry a hazard has just logged. */
  tag(personId) { const l = this.eventLog.get(this.d); l[l.length - 1].personId = personId; }

  // ── How one thing leads to another (stories.js) ─────────────────────────────

  /** What made this happen, as far as the model knows: { id, day, personId } or null. */
  causeOf(id) {
    const s = this.s, d = this.d; let best = null;
    for (const [cause, days] of CAUSES[id] || []) { const day = s.last[ID[cause]]; if (d - day <= days && (!best || day > best.day)) best = { id: cause, day }; }
    if (id === 'addiction_onset' && s.depressed) best = { id: 'depression_episode', day: s.last[ID.depression_episode] };
    const after = AFTER[id]; if (after && !s.count[ID[id]]) best = { id: after, day: s.last[ID[after]] };
    const over = OVER[id] && s.kept[OVER[id].kind][OVER[id].theme]; if (over) return { id: over.event, day: over.day, mark: over.id, ...(over.personId && { personId: over.personId }) };
    const bad = DRIVEN[id];
    if (!best && bad && (bad[0] === 'stress' ? s.stress > bad[1] : s.happiness < bad[1])) {
      let top = 2; this.felt = this.felt.filter(x => d - x.day < 500);
      for (const x of this.felt) { const v = (bad[0] === 'stress' ? x.stress : -x.happiness) * Math.exp((x.day - d) * 0.006); if (v > top) { top = v; best = { id: x.id, day: x.day, personId: x.entry.personId }; } }
    }
    if (!best || best.personId) return best;
    const p = this.eventLog.get(best.day)?.find(x => x.id === best.id)?.personId; return p ? { ...best, personId: p } : best;
  }

  /** At the end of a day with events: what they do to people, and what stays. */
  settle() {
    const { s, d } = this; if (!this.fresh.length) return; const today = this.fresh; this.fresh = [];
    for (const e of today) {
      const p = e.personId && this.people.get(e.personId);
      if (p && TIES[e.id]) (p.ties ||= []).push({ id: e.id, day: d, v: TIES[e.id][0] });
      if (!s.alive) continue;
      if (MADE[e.id] && this.heirlooms.length < 3 && !this.heirlooms.some(x => x.kind === MADE[e.id][0])) { const [kind, what] = MADE[e.id], x = { kind, name: `${this.name.first}'s ${what}`, made: true, history: [] }; this.heirlooms.push(x); s.kept.held.push(x); this.thing(null, x, `made by ${this.name.first}, at ${Math.floor(s.y)}`, 'star'); }
      if (e.id === 'learn_swim' && s.kept.fear.water) this.face('water', 'fear');
      const over = OVER[e.id]; if (over) this.face(over.theme, over.kind);
      if (/_death$/.test(e.id) && p && !p.species) this.grieve(e, p);
      if (this.marks.length >= 11) continue;
      for (const m of MARKS) {
        if (!m.on.test(e.id) || s.y < m.ages[0] || s.y > m.ages[1] || this.marks.some(x => x.id === m.id) || e.id === 'family_member_death' && !/^(mother|father)$/.test(p.role)) continue;
        if (m.chance < 0.9 && d - (this.marks.at(-1)?.day ?? -1e9) < 400 || m.pull < 0 && [s.hobby, s.hobby2].some(h => h && inTheme(m.theme, HOBBY[h].id))) continue;      // whose whole life is swimming gets back in the next day
        if (makeNpcRng(this.seed ^ hash(m.id))() < m.chance) this.mark(m, e, e.personId);
      }
    }
    if (d % 50 === 0) this.felt = this.felt.filter(x => d - x.day < 500);
  }

  mark(m, e, personId) {
    const s = this.s, x = { id: m.id, day: this.d, event: e.id, theme: m.theme, pull: m.pull, moves: m.moves, text: m.text, recall: m.recall, faced: null }; if (personId) x.personId = personId;
    this.marks.push(x); e.mark = m.id; shift(this.traits, m.moves, s.y);
    if (m.pull < 0) s.kept[m.id.startsWith('grief') ? 'grief' : 'fear'][m.theme] = x; this.draw(); this.dirty = true;
  }
  /** It is over: they went back. */
  face(theme, kind) { const s = this.s, x = s.kept[kind][theme]; if (!x) return; x.faced = this.d; delete s.kept[kind][theme]; shift(this.traits, OVERCOME, s.y); this.draw(); }
  draw() {
    this.drawn.fill(1); for (const m of this.marks) if (m.theme && m.pull > 0) for (const i of THEME_OF[m.theme]) this.drawn[i] = 2;
    for (const m of this.marks) if (m.pull < 0 && m.faced === null) for (const i of THEME_OF[m.theme]) this.drawn[i] = 0;
  }
  /** Somebody died. What the star did most in those years is not done any more; and what was not said stays. */
  grieve(e, p) {
    const s = this.s, d = this.d, r = makeNpcRng(p.seed ^ 0x9e11);
    if (p.ties && tieOn(p, d) < GRUDGE && s.y > 16) { const w = tieWhy(p, d); this.at(d + 12, () => { if (!s.dementia) this.log('unsaid', p.id, { why: { id: w?.id ?? e.id, day: w?.day ?? d, personId: p.id } }); }); }
    if (s.y < 12 || /grand/.test(p.role) || r() > 0.55 || this.marks.some(m => m.id.startsWith('grief_'))) return;
    let top = null, most = 2.5; for (const k in GOOD_TIMES) { let n = 0; for (const [day, l] of this.eventLog) if (day > d - 12 * YEAR && day > (p.metOnDay ?? p.birthDay)) for (const x of l) if (GOOD_TIMES[k].has(x.id)) n += k === 'music' || k === 'water' ? 0.45 : 1; if (n > most && !s.kept.fear[k] && ![s.hobby, s.hobby2].some(h => h && inTheme(k, HOBBY[h].id))) { most = n; top = k; } }
    if (top) this.mark(GRIEF[top], e, p.id);
  }

  // ── Who, for a story ────────────────────────────────────────────────────────

  closest(rng) { const s = this.s; return this.people.get(weighted(rng, s.friends, id => Math.exp(tieOn(this.people.get(id), this.d) / 20))); }
  owed() { const s = this.s; return s.kept.owes.find(o => this.d - o.day > 250 && s.friends.includes(o.id)); }
  /** The one of this kind who fits the part, or null. */
  somebody(kind) {
    const d = this.d, age = p => (d - p.birthDay) / YEAR, ok = (p, a, b) => p && p.birthDay <= d && !(p.metOnDay > d) && p.deathDay > d + 1 && age(p) >= a && age(p) <= b, P = this.people;
    if (kind === 'parent') return this.elders.find(p => ok(p, 18, 90) && !(p.livesApartSince <= d)) ?? null;
    if (kind === 'grandparent') return ['maternal_grandmother', 'paternal_grandmother', 'maternal_grandfather', 'paternal_grandfather'].map(id => P.get(id)).find(p => ok(p, 40, 92)) ?? null;
    if (kind === 'heir') return this.kidList.filter(p => ok(p, 16, 99)).sort((a, b) => tieOn(b, d) - tieOn(a, d) || a.birthDay - b.birthDay)[0] ?? null;
    return (kind === 'grandchild' ? this.grandList : this.kidList).find(p => ok(p, kind === 'grandchild' ? 5 : 4, kind === 'grandchild' ? 24 : 11)) ?? null;
  }

  // ── Heirlooms ───────────────────────────────────────────────────────────────

  planHeirloom(r) {
    if (r() > 0.88) return; const P = this.people, kinds = Object.keys(HEIRLOOMS), kind = pick(r, kinds), [what, origins] = HEIRLOOMS[kind];
    const owner = P.get(pick(r, ['maternal_grandmother', 'maternal_grandfather', 'paternal_grandmother', 'paternal_grandfather'])), heir = P.get(owner.id.startsWith('maternal') ? 'mother' : 'father'), got = owner.birthDay + Math.round((17 + r() * 14) * YEAR);
    const x = { kind, name: `${owner.name.first}'s ${what}`, history: [{ day: got, holder: owner.id, text: `${owner.name.first} had it first: ${pick(r, origins)}` }] }, mine = r(), early = r(); this.heirlooms.push(x);
    const toStar = (p, how) => { if (this.holder(x) !== p.id || this.terminal) return; const e = this.log('heirloom_given', p.deathDay > this.d ? p.id : null, p.deathDay > this.d ? null : { from: p.id }); this.s.kept.held.push(x); this.thing(e, x, how, 'star'); };
    const pass = (p, next) => {                 // the owner dies: the star, or the next in line
      const s = this.s; if (this.holder(x) !== p.id) return;
      const sib = this.household.find(q => q.role.startsWith('sibling') && q.birthDay < this.d - 16 * YEAR && q.deathDay > this.d + 40);
      if (next && (s.y < 9 || mine > 0.45)) return this.thing(null, x, `it went to ${next.name.first} when ${p.name.first} died`, next.id);
      this.at(this.d + 20 + Math.round(r() * 25), () => {
        if (!next && sib && mine > 0.72 && s.y > 15) { const e = this.log('heirloom_gone', sib.id, { why: { id: 'family_member_death', day: p.deathDay, personId: p.id } }); return this.thing(e, x, `${sib.name.first} took it after ${p.name.first} died`, sib.id); }
        toStar(p, `it came to ${this.name.first} when ${p.name.first} died`);
      });
    };
    if (owner.deathDay > 0) this.at(owner.deathDay, () => pass(owner, heir.deathDay > this.d ? heir : null));
    else x.history.push({ day: owner.deathDay, holder: heir.id, text: `it went to ${heir.name.first} when ${owner.name.first} died` });
    this.at(heir.deathDay, () => pass(heir, null));
    if (early < 0.3) this.at(18 * YEAR + Math.round(r() * 12 * YEAR), () => { const p = P.get(this.holder(x)); if (p && p.deathDay > this.d + 2 && (p === heir || p === owner)) toStar(p, `${p.name.first} gave it to ${this.name.first}, and did not say much`); });
  }
  holder(x) { return x.history.at(-1).holder; }
  /** Something happened to a thing. */
  thing(e, x, text, holder) { x.history.push({ day: this.d, holder, text }); if (e) { e.thing = x.name; e.kind = x.kind; } }
  loseThing(x, e) { const s = this.s; s.kept.held.splice(s.kept.held.indexOf(x), 1); x.lostOn = this.d; s.kept.missing.push(x); this.thing(e, x, `lost, when ${this.name.first} was ${Math.floor(s.y)}`, 'lost'); }
  findThing(e) { const s = this.s, x = s.kept.missing.shift(), p = e.personId && this.people.get(e.personId); e.why = { id: 'heirloom_lost', day: x.lostOn }; s.kept.held.push(x); const n = Math.round((this.d - x.lostOn) / YEAR); this.thing(e, x, `found again${p ? ` by ${p.name.first}` : ''}, after ${n < 2 ? 'more than a year' : `${n} years`}`, 'star'); }
  /** Nobody is there for it after all: it never happened. */
  undo(e) { const l = this.eventLog.get(this.d); l.splice(l.indexOf(e), 1); if (!l.length) this.eventLog.delete(this.d); this.s.count[ID[e.id]]--; this.fresh.splice(this.fresh.indexOf(e), 1); }
  passOn(e, kind) {
    const s = this.s, x = s.kept.held[0], p = this.somebody(kind); if (!p) return this.undo(e);
    e.personId = p.id; s.kept.held.shift(); this.thing(e, x, `${this.name.first} gave it to ${p.name.first}, and told the whole story`, p.id);
  }
  /** The last page: who has the things now. */
  leaveThings() {
    const s = this.s, ok = p => p.deathDay > this.d && !(p.metOnDay > this.d) && p.birthDay <= this.d, p = this.kidList.find(ok) ?? this.grandList.find(ok) ?? this.household.find(ok) ?? s.friends.map(id => this.people.get(id)).find(ok);
    for (const x of s.kept.held) this.thing(null, x, p ? `${this.name.first} kept it to the last day. ${p.name.first} has it now` : `${this.name.first} kept it to the last day. It is in our prop store now`, p?.id ?? 'gone');
  }

  // ── People ──────────────────────────────────────────────────────────────────

  /** Create a person. birthDay is relative to the protagonist's birth. They are alive on `aliveOn`. */
  person(id, salt, { sex, birthDay, last, aliveOn = null, category = 0, retire = true }) {
    const seed = deriveNpcSeed(this.seed, salt), rng = makeNpcRng(seed);
    const rolled = rng() < 0.5 ? 0 : 1;
    const p = {
      id, role: id, seed, sex: sex ?? rolled, birthDay: 0, deathDay: 0,
      hairType: Math.floor(rng() * 4), hairColor: Math.floor(rng() * 4), eyeColor: Math.floor(rng() * 4), name: null,
    };
    p.birthDay = typeof birthDay === 'function' ? birthDay(rng) : birthDay;
    const age = aliveOn === null ? 0 : (aliveOn - p.birthDay) / YEAR;
    p.deathDay = p.birthDay + Math.ceil(sampleDeathAge(rng, age) * YEAR);
    if (aliveOn !== null && p.deathDay <= aliveOn) p.deathDay = aliveOn + 1;
    let first = '';
    for (let i = 0; i < 8; i++) { first = pick(rng, p.sex ? MALE : FEMALE); if (!this.usedNames.has(first)) break; }
    this.usedNames.add(first);
    const rolledLast = pick(rng, LAST);
    p.name = new PersonName(first, last ?? rolledLast);
    const cat = category || 1 + Math.floor(rng() * 4), job = pick(rng, CAREERS[cat]).titles[1];
    if (retire) p.occupation = job;
    this.people.set(id, p);
    return p;
  }

  generateFamily() {
    const r = makeRng(this.seed, -2), t = this.traits;
    const selfRng = makeNpcRng(deriveNpcSeed(this.seed, SALT.self));
    const ownLast = pick(selfRng, LAST), maiden = pick(selfRng, LAST), ownFirst = pick(selfRng, t.sex ? MALE : FEMALE);
    const last = this.who.last || ownLast, first = this.who.first || ownFirst;
    this.name = new PersonName(first, last);
    this.usedNames.add(this.who.known || first);
    const gen = (from, base, span) => from - Math.round((base + r() * span) * YEAR);
    const mb = gen(0, 20, 18), fb = gen(0, 21, 21);
    const born = { mother: mb, father: fb, maternal_grandmother: gen(mb, 20, 15), maternal_grandfather: gen(mb, 21, 17),
      paternal_grandmother: gen(fb, 20, 15), paternal_grandfather: gen(fb, 21, 17) };
    for (const role in born) {
      const sex = role.endsWith('mother') ? 0 : 1;
      const side = role.startsWith('maternal') ? maiden : last;
      // Parents live to see the protagonist; grandparents lived to have the parents.
      const aliveOn = role === 'mother' || role === 'father' ? 0 : role.startsWith('maternal') ? mb : fb;
      const p = this.person(role, SALT[role], { sex, birthDay: born[role], last: side, aliveOn });
      if (p.deathDay > 0) this.at(p.deathDay, () => this.relativeDies(p));
    }
    // Siblings: mother aged 18–43, never closer than 14 months to one another.
    const n = Math.floor(r() * r() * 4.6), days = [0], mother = this.people.get('mother'), father = this.people.get('father');
    for (let i = 0; i < n; i++) {
      const b = Math.round((r() * 18 - 9) * YEAR), m = (b - mb) / YEAR;
      if (m < 18 || m > 43 || b >= mother.deathDay || b >= father.deathDay || days.some(x => Math.abs(x - b) < 430)) continue;
      const p = this.person(`sibling_${days.length - 1}`, SALT.sibling + 0x10000 * (days.length - 1),
        { birthDay: b, last, aliveOn: Math.max(b, 0) });
      days.push(b);
      if (b > 0) this.at(b, () => this.log('sibling_born', p.id));
      this.at(p.deathDay, () => this.relativeDies(p));
      this.household.push(p);
    }
    this.household.push(mother, father);
    this.elders = [mother, father];
  }

  relativeDies(p) {
    const s = this.s, close = !p.role.includes('grand') || this.s.y < 25;
    const child = p.role.startsWith('child'), parent = p.role === 'mother' || p.role === 'father';
    const rng = makeNpcRng(p.seed ^ 0x5bd1e995);
    this.log(child ? 'child_death' : 'family_member_death', p.id, { attended: rng() < (parent || child ? 0.95 : close ? 0.85 : 0.65) });
    this.add('happiness', child ? -38 : parent ? -20 : close ? -11 : -7);
    this.add('loneliness', child ? 16 : parent ? 9 : 4);
    this.add('stress', child ? 25 : parent ? 11 : 4);
    if (child) {
      s.numChildren--;
      if (rng() < 0.45) this.at(this.d + 30, () => { if (!s.depressed && !done(s, 'depression_episode')) { this.log('depression_episode'); s.depressed = true; s.depressedUntil = this.d + 150 + rng() * 300; } });
    }
    if (parent) {
      // An estate passes on when the last parent dies.
      const other = this.people.get(p.role === 'mother' ? 'father' : 'mother');
      if (other.deathDay <= this.d && s.y > 18 && rng() < 0.12 + s.parentWealth * 0.0095) {
        const share = s.parentWealth * (0.12 + rng() * 0.3);
        this.at(this.d + 40 + rng() * 120, () => { this.log('inheritance'); this.add('wealthLevel', share); });
      }
    }
  }

  // ── Growing up ──────────────────────────────────────────────────────────────

  planChildhood(r) {
    const s = this.s, t = this.traits, on = (years, fn) => this.at(years * YEAR, fn);
    this.d = -1;                    // so that at() accepts day 0
    this.at(0, () => this.log('birth'));
    this.d = 0;
    on(0.8 + r() * 0.5, () => this.log('first_word'));
    on(0.85 + r() * 0.55, () => this.log('first_steps'));
    on(5, () => { s.eduStage = 1; this.log('kindergarten_start'); });
    on(6.2, () => { s.eduStage = 2; this.log('first_day_school'); });
    on(12.2, () => { s.eduStage = 3; this.log('middle_school_start'); });
    on(5.9 + r() * 1.4, () => this.log('lost_tooth'));
    const bike = 5 + r() * r() * 7;
    if (r() < 0.9) on(bike, () => this.log('learn_bike'));
    if (r() < 0.78 - t.introversion * 0.25) on(17.85, () => { if (s.eduStage === 3) this.log('prom'); });
    const u = r(), gap = r(), grant = r(), delay = r(), reunions = [r(), r(), r()];
    on(18, () => {
      s.eduStage = 4;
      this.log('graduation_party', null, { level: 'school' });
      const drive = -0.95 + t.ambition * 1.65 + (s.knowledge - 45) * 0.018 + (s.parentWealth - 44) * 0.018;
      if (u < 1 / (1 + Math.exp(-1.35 * drive))) {
        s.plannedCollege = true;
        if (grant < 0.05 + Math.max(0, s.knowledge - 42) * 0.02 * (0.5 + t.ambition)) { s.scholar = true; this.at(this.d + 25, () => this.log('scholarship')); }
        const wait = gap < 0.12 ? 80 + 365 : 80;
        s.busyUntil = this.d + wait + 30;
        if (wait > 100) this.at(this.d + 60 + delay * 60, () => { this.log('gap_year', null, { place: this.abroad(r, 1) }); });
        this.at(this.d + wait, () => { this.log('college_enrollment'); this.enroll(r); });
      }
    });
    [28.3, 43.3, 58.3].forEach((y, i) => { if (reunions[i] < 0.5 - t.introversion * 0.25) on(y, () => { if (!s.dementia) this.log('school_reunion'); }); });
  }

  /** Season 3: what happens to the family around the star. */
  planFamily(r) {
    const s = this.s, on = (years, fn) => this.at(years * YEAR, fn), [mother, father] = this.elders, both = () => mother.deathDay > this.d && father.deathDay > this.d;
    const split = r(), when = 3 + r() * 14, who = r(), again = r(), wait = 1.2 + r() * 3.5, broke = r(), brokeAt = 4 + r() * 13;
    if (split < 0.24) on(when, () => {
      if (!both()) return; const out = who < 0.8 ? father : mother; out.livesApartSince = this.d; this.log('parents_divorce', out.id);
      if (again < 0.55 && when + wait < 18) on(when + wait, () => this.log('parent_new_partner'));
    });
    if (broke < 0.16) on(brokeAt, () => { if (both()) this.log('parent_job_loss'); });
    for (const p of this.household) if (p.role.startsWith('sibling')) {
      const wed = r(), wedAge = 23 + (r() + r()) * 7, kids = Math.floor(r() * 3), first = wedAge + 1 + r() * 3, step = 2 + r() * 2, alive = fn => () => { if (p.deathDay > this.d && s.y > 1.5 && !s.dementia) fn(); };
      if (wed < 0.62) this.at(p.birthDay + wedAge * YEAR, alive(() => { if (s.feudSib !== p.id) return this.log('sibling_wedding', p.id); const w = tieWhy(p, this.d); this.log('empty_chair', p.id, w && { why: { id: w.id, day: w.day, personId: p.id } }); }));
      for (let k = 0; k < kids; k++) this.at(p.birthDay + (first + k * step) * YEAR, alive(() => this.log('niece_nephew_born', p.id)));
    }
    const told = 15 + r() * 9; if (s.sameSex) on(told, () => this.log('coming_out'));
    for (const n of [1, 18, 30, 40, 50, 60, 70, 80, 90, 100]) this.at(Math.ceil(n * YEAR), () => this.log('big_birthday', null, { age: n }));
  }

  /** Season 2: dates of small firsts, quirks, and when a goal takes hold. */
  planDepth(r) {
    const s = this.s, t = this.traits, on = (years, fn) => this.at(years * YEAR, fn), once = (id, extra) => () => { if (!done(s, id)) this.log(id, null, extra); };
    const u = Array.from({ length: 12 }, () => r());
    if (u[0] < 0.93) on(0.9 + u[1] * 1.4, once('first_haircut'));
    if (u[2] < 0.72) on(4.6 + u[3] * 4.6, once('learn_swim'));
    if (u[4] < 0.95) on(9.6 + u[5] * u[5] * 6, once('first_phone'));
    if (u[6] < 0.34) {
      const buried = 8 + u[7] * 5, back = buried + 22 + u[8] * 30;
      on(buried, () => this.log('time_capsule', null, { opened: false }));
      if (u[9] < 0.8) on(back, () => { if (s.housing !== 5) this.log('time_capsule', null, { opened: true }); });
    }
    on(27 + (u[10] + r()) * 13, once('first_grey_hair'));
    on(43 + u[11] * 12, () => { if (!done(s, 'got_glasses')) this.log('reading_glasses'); });
    const left = QUIRKS.map(q => ({ q, w: 0.25 + liking(t, q.trait || '') ** 2 * 1.5 }));
    for (let i = 0, n = r() < 0.55 ? 3 : 2; i < n; i++) { const x = weighted(r, left, x => x.w); left.splice(left.indexOf(x), 1); this.quirks.push({ id: x.q.id, name: x.q.name }); }
    this.collects = pick(r, COLLECTIONS);
    for (const [p, a, b] of [[1, 6.5, 13], [0.72, 18, 28], [0.5, 34, 50], [0.42, 58, 70]]) {
      const x = r(), y = r(), seed = Math.floor(r() * 2 ** 31);
      if (x < p) on(a + y * (b - a), () => this.setGoal(makeNpcRng(seed)));
    }
  }

  // ── Goals ───────────────────────────────────────────────────────────────────

  setGoal(rng) {
    const s = this.s, t = this.traits, y = s.y;
    if (s.dementia || this.open.length > 2) return;
    for (const id of ['old_friend', 'road']) s.goalBase[id] = s.count[ID[id === 'road' ? 'road_trip' : 'rekindled_friendship']];
    const can = GOALS.filter(g => y >= g.ages[0] && y <= g.ages[1] && !this.goals.some(x => x.id === g.id) && !g.reached(s)).map(def => ({ def, w: def.want(s, t) })).filter(x => x.w > 0);
    if (!can.length) { if (!this.goals.length) this.at(this.d + 300, () => this.setGoal(rng)); return; }      // everybody wants something, sooner or later
    const { def } = weighted(rng, can, x => x.w), goal = { id: def.id, name: def.name, icon: def.icon, setDay: this.d, doneDay: null, droppedDay: null };
    this.goals.push(goal);
    this.open.push({ goal, def });
    this.pursue();
  }

  /** Recompute what the open goals do to the hazards. */
  pursue() {
    this.boost.fill(1);
    for (const { def } of this.open) for (const id in def.boost) this.boost[HAZARD_OF[id]] *= def.boost[id];
    this.dirty = true;
  }

  checkGoals() {
    const s = this.s;
    s.goalAge = 0;
    for (const x of [...this.open]) {
      const late = s.y > x.def.until;
      if (!late && !x.def.reached(s)) { s.goalAge = Math.max(s.goalAge, (this.d - x.goal.setDay) / YEAR); continue; }
      if (!late && this.d - x.goal.setDay < 45) continue;       // nobody gets there in a month
      this.open.splice(this.open.indexOf(x), 1);
      x.goal[late ? 'droppedDay' : 'doneDay'] = this.d;
      this.log(late ? 'goal_dropped' : 'goal_reached', null, { goal: x.goal.id });
      this.pursue();
    }
  }

  dropGoal(rng, e) {
    const old = this.open.filter(x => this.d - x.goal.setDay > 2 * YEAR), x = pick(rng, old.length ? old : this.open);
    this.open.splice(this.open.indexOf(x), 1);
    x.goal.droppedDay = this.d;
    e.goal = x.goal.id;
    this.pursue();
  }

  // ── Hobbies ─────────────────────────────────────────────────────────────────

  /** 0..1, fixed for life: some gift, some temperament. */
  aptitude(h) {
    const x = HOBBY[h], gift = makeNpcRng(deriveNpcSeed(this.seed, SALT.aptitude + h))(), arty = x.family === 'art' || x.family === 'stage';
    return clamp(gift * 0.6 + liking(this.traits, x.likes) * 0.25 + (arty ? this.s.talent : this.traits.conscientiousness) * 0.15, 0, 1);
  }

  /** How attractive a hobby is now; 0 = out of the question. */
  appeal(h) {
    const s = this.s, x = HOBBY[h], c = this.climate, sea = c.region === 'coast';
    if (s.y < x.from || s.y > x.to - (x.to > 99 ? 0 : 6) && s.y > x.from + 10 || x.physical && s.disabled || s.wealthLevel < x.cost || has(s, h)) return 0;
    let w = 0.15 + liking(this.traits, x.likes) ** 2 * 2.4;
    for (const k in s.kept.fear) if (inTheme(k, x.id)) return 0;
    if (x.climate === 'cold') w *= s.climate.snow >= 1 ? 1.8 : s.wealthLevel > 60 ? 0.35 : 0;
    if (x.climate === 'warm') w *= !sea || c.id === 'nordic' ? 0 : s.warm || c.id === 'mediterranean' ? 2.4 : 0.8;
    if (x.climate === 'wet') w *= c.id === 'desert' ? 0 : sea ? 1.8 : 1;
    if (x.climate === 'bees') w *= c.id === 'desert' || c.region === 'city' ? 0.2 : 1;
    if (h === 15 || h === 21) w *= c.region === 'mountains' ? 2 : c.region === 'plains' ? 0.6 : 1;
    if (x.physical) w *= (s.fitness / 55) ** 1.5;
    if (x.family === 'craft' || x.family === 'nature') w *= s.y < 25 ? 0.45 : s.y > 55 ? 1.5 : 1;
    if (h === 3) w *= s.y > 45 ? 4 : 1.6;
    if (h === 5) w *= 2.2;
    if (h === 4 || h === 9) w *= 1.7;
    if (h === 34 || h === 7) w *= 1.3;
    if (h === 11) w *= s.y < 30 ? 1.7 : 0.5;
    if (h === 18) w *= s.y < 20 ? 1.8 : 0.8;
    return w;
  }

  newHobby(rng, e) {
    const can = HOBBY.map((x, h) => ({ h, w: h && this.appeal(h) })).filter(x => x.w > 0);
    e.hobby = can.length ? weighted(rng, can, x => x.w).h : [5, 33, 27].find(h => !has(this.s, h));
    this.takeUp(e.hobby, rng);
    if (this.s.hobby2 === e.hobby) e.second = true;
  }

  /** Start a hobby: as the first, beside the first, or in place of one of them. */
  takeUp(h, rng) {
    const s = this.s;
    if (has(s, h)) return;
    const main = !s.hobby || (s.hobby2 ? rng() < 0.35 : rng() < 0.15);
    const tired = this.d + (1.2 + rng() * 6 + this.aptitude(h) ** 2 * 42) * YEAR;      // the interest lasts longer where there is talent
    if (main) { this.layAside(s.hobby, s.hobbySkill); s.hobby = h; s.hobbySkill = this.recall(h); s.tired = tired; }
    else { this.layAside(s.hobby2, s.skill2); s.hobby2 = h; s.skill2 = this.recall(h); s.skill2Day = this.d; s.tired2 = tired; }
    this.dirty = true;
  }
  layAside(h, skill) { if (h) this.skills[h] = { skill, day: this.d }; }
  /** Skill fades without use, to about half. */
  recall(h) {
    const old = this.skills[h], start = 3 + this.aptitude(h) * 9;
    return old ? Math.max(start, old.skill * (0.5 + 0.5 * Math.exp(-(this.d - old.day) / YEAR / 9))) : start;
  }

  /** Once per refresh: the second hobby grows, bodies give up some hobbies, the better one leads, milestones. */
  practise() {
    const s = this.s, keep = h => { const x = HOBBY[h]; return s.y <= x.to && !(x.physical && s.disabled) && !(s.housing === 5 && (x.physical || x.family === 'nature' && h !== 22)); };
    if (s.hobby2) {
      s.skill2 += ((28 + this.aptitude(s.hobby2) * 62) * (0.55 + 0.45 * s.active) - s.skill2) * Math.min(1, (this.d - s.skill2Day) * 0.0006);
      s.skill2Day = this.d;
      if (!keep(s.hobby2) || this.d > s.tired2) { this.layAside(s.hobby2, s.skill2); s.hobby2 = 0; s.skill2 = 0; }
    }
    if (s.hobby && (!keep(s.hobby) || this.d > s.tired)) { this.layAside(s.hobby, s.hobbySkill); s.hobby = s.hobby2; s.hobbySkill = s.skill2; s.tired = s.tired2; s.hobby2 = 0; s.skill2 = 0; }
    if (s.hobby2 && s.skill2 > s.hobbySkill + 10) { [s.hobby, s.hobby2] = [s.hobby2, s.hobby]; [s.hobbySkill, s.skill2] = [s.skill2, s.hobbySkill]; [s.tired, s.tired2] = [s.tired2, s.tired]; }
    if (!s.hobby) { s.hobbySkill = 0; return; }
    const n = this.miles[s.hobby] || 0;
    if (n < 3 && s.hobbySkill >= [35, 60, 82][n]) { this.miles[s.hobby] = n + 1; this.log('hobby_milestone', null, { hobby: s.hobby, level: n + 1 }); }
  }

  /** An item of `list` this life has not had yet, if there is one. */
  newOne(rng, list, key) {
    const old = this.seen[key], fresh = list.filter(x => !old.includes(x)), x = pick(rng, fresh.length ? fresh : list);
    if (fresh.length) old.push(x);
    return x;
  }

  /** A trip abroad: a country, new with chance pNew. */
  abroad(rng, pNew) {
    const s = this.s, old = this.seen.countries;
    if (old.length && rng() >= pNew) return pick(rng, old);
    const x = this.newOne(rng, COUNTRIES, 'countries');
    s.countriesVisited = old.length;
    return x;
  }

  chooseCar(rng) {
    const s = this.s, t = this.traits, w = s.wealthLevel, kids = s.numChildren;
    this.car = weighted(rng, Object.entries({ hatchback: 2.4, sedan: 1.5 + s.y / 50, wagon: kids ? 2 : 0.5, suv: w > 40 ? 1 + kids * 0.6 : 0.2, pickup: s.jobCategory === 3 ? 2.2 : 0.3, van: kids > 2 || s.business ? 1.4 : 0.15,
      sports: w > 68 ? 1.1 : 0.03, convertible: w > 55 ? 0.6 + (this.climate.id === 'mediterranean' ? 0.7 : 0) : 0.05, beetle: 0.35 + t.openness * 0.6, kei: 0.5, classic: w > 45 ? 0.2 + t.openness * 0.5 : 0.05, electric: 0.5 + w * 0.015,
      camper: (t.openness > 0.6 ? 0.6 : 0.1) * (s.retired ? 2.5 : 1), motorbike: has(s, 36) ? 3 : 0.1, scooter: w < 30 ? 0.5 : 0.1 }), x => x[1])[0];
    return this.car;
  }

  losePet(rng, e) {
    const s = this.s, id = s.petId;
    e.personId = id;
    const p = this.people.get(id), back = rng() < 0.84, days = 1 + Math.floor(rng() * rng() * 12);
    if (this.d + days >= p.deathDay) return;
    this.at(this.d + days, () => { if (s.petId !== id || this.terminal) return; if (back) this.log('pet_found', id, { days }); else this.rehomePet(); });
  }

  /** State side of enrolling; the event itself is logged by the caller. */
  enroll(rng) {
    const s = this.s;
    if (s.employed) this.endJob();
    s.inCollege = true; s.eduStage = 5; s.collegeStart = this.d;
    if (s.housing === 0 && rng() < 0.68) this.leaveNest(1);
    this.add('debtLevel', s.scholar ? 3 : clamp(34 - s.parentWealth * 0.4, 0, 30));
    const start = this.d;
    this.at(this.d + 4 * YEAR - 90, () => {
      if (s.collegeStart !== start) return;
      s.inCollege = false; s.eduStage = 6;
      if (s.housing === 1) s.housing = 0;
      this.log('graduation_party', null, { level: 'college' });
    });
  }

  warmHouse(rng) {
    const s = this.s, at = s.housing, go = rng() < 0.3 + this.traits.extraversion * 0.5;
    this.at(this.d + 12 + rng() * 45, () => { if (go && s.housing === at && !this.terminal) this.log('housewarming'); });
  }

  /** The household's wealth stays with the parents; the child leaves with a small share of it. */
  leaveNest(housing) {
    const s = this.s;
    if (!s.leftNest) { s.leftNest = true; s.wealthLevel = 8 + s.wealthLevel * 0.35; }
    s.housing = housing;
  }

  // ── Work ────────────────────────────────────────────────────────────────────

  startJob(rng, tier, category = 0) {
    const s = this.s, day = this.d;
    if (!category) {
      const u = rng(), grad = s.eduStage === 6;
      const c = s.talent > 0.75 ? 0.14 : 0;
      category = grad ? (u < 0.17 + c ? 4 : u < 0.77 ? 2 : u < 0.93 ? 1 : 3) : (u < 0.07 + c ? 4 : u < 0.2 + c ? 2 : u < 0.6 ? 1 : 3);
    }
    this.leaveJob();
    s.employed = true; s.everWorked = true; s.jobTier = tier; s.jobCategory = category;
    s.payLuck = rng();
    const old = this.career, roll = rng();
    // Same line of work, usually the same career; otherwise a new one that the diploma allows.
    if (!(old && old.category === category && roll < 0.8)) this.career = pick(rng, CAREERS[category].filter(c => (s.eduStage === 6 || !c.degree) && c !== old));
    this.jobs.push({ from: day, to: null, category, title: this.career.titles[tier - 1], tier, work: this.career.work });
    s.cookJob = /kitchen|bakery/.test(this.career.work);
    this.retitle();
    if (!s.count[ID.new_job] && !s.incomeLevel) s.incomeLevel = 12;
    s.incomeLevel = Math.max(s.incomeLevel, s.incomeTarget * 0.8);
    const n = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const p = this.person(`coworker_${s.nextCoworker}`, SALT.coworker + s.nextCoworker++, {
        birthDay: r => day - Math.round((20 + r() * 42) * YEAR), aliveOn: day, category });
      p.metOnDay = day;
      s.coworkers.push(p.id);
    }
  }

  /** Title, pay level and tier history follow the current tier. */
  retitle() {
    const s = this.s, job = this.jobs[this.jobs.length - 1];
    if (!job || job.to !== null) return;
    if (job.from !== this.d && job.tier !== s.jobTier) {
      job.to = this.d;
      this.jobs.push({ from: this.d, to: null, category: job.category, title: this.career.titles[s.jobTier - 1], tier: s.jobTier, work: job.work, promoted: true });
    }
    const cur = this.jobs[this.jobs.length - 1];
    cur.fullTitle = cur.title;
    s.incomeTarget = clamp([0, 19, 35, 53, 76][s.jobTier] + [0, -3, 6, 1, -2][s.jobCategory] + (s.payLuck - 0.5) * 16, 8, 96);
  }

  leaveJob() {
    this.s.cookJob = false;
    const s = this.s, job = this.jobs[this.jobs.length - 1];
    if (job && job.to === null) job.to = this.d;
    for (const id of s.coworkers) this.people.get(id).leftOnDay = this.d;
    s.coworkers = [];
  }

  endJob() {
    const s = this.s;
    this.leaveJob();
    s.employed = false; s.business = false; s.incomeLevel = 0;
  }

  // ── Love ────────────────────────────────────────────────────────────────────

  addPartner(seedSalt, spec) {
    const s = this.s, p = this.person(`partner_${s.nextPartner++}`, seedSalt, spec);
    return this.beginRelationship(p);
  }

  beginRelationship(p) {
    const s = this.s, day = this.d;
    p.metOnDay = day;
    s.partner = p; s.partnerId = p.id; s.inRelationship = true; s.widowed = false; s.relStart = day; s.engaged = false;
    s.partnerIncome = 12 + ((p.seed >>> 8) % 1000) / 1000 * 50;
    this.at(p.deathDay, () => { if (s.partner && s.partner.seed === p.seed) this.partnerDies(); });
    this.tag(p.id);
    return p;
  }

  meetPartner(rng) {
    const s = this.s, day = this.d, y = s.y, spread = clamp((y - 14) * 0.4, 0.8, 8);
    const sex = s.sameSex ? s.sex : 1 - s.sex;
    this.addPartner(SALT.partner + s.nextPartner, {
      sex, aliveOn: day,
      birthDay: r => day - Math.round(Math.max(y < 18 ? 15 : 17.5, y + (r() + r() - 1) * spread + (sex ? 1 : -1) * Math.min(1.5, spread * 0.3)) * YEAR),
    });
  }

  /** A coworker of a plausible age becomes the partner: same face, same name, new id. */
  workRomance(rng) {
    const s = this.s;
    const near = s.coworkers.map(id => this.people.get(id)).find(p => p.sex === (s.sameSex ? s.sex : 1 - s.sex)
      && Math.abs((this.d - p.birthDay) / YEAR - s.y) < 12 && p.deathDay > this.d);
    if (!near) return this.meetPartner(rng);
    const p = { ...near, id: `partner_${s.nextPartner}`, role: `partner_${s.nextPartner++}`, formerId: near.id };
    this.people.set(p.id, p);
    near.leftOnDay = this.d;
    s.coworkers = s.coworkers.filter(id => id !== near.id);
    this.beginRelationship(p);
  }

  engage(rng) {
    const s = this.s, p = s.partner;
    s.engaged = true;
    this.tag(s.partnerId);
    this.at(this.d + 110 + rng() * 420, () => { if (s.partner === p && s.engaged && !s.married) this.marry(); });
  }

  marry() {
    const s = this.s, p = s.partner, id = `spouse_${s.nextSpouse++}`, day = this.d;
    const spouse = { ...p, id, role: id, formerId: p.id, metOnDay: day, marriedOnDay: day, leftOnDay: null };
    delete spouse.leftOnDay;
    p.leftOnDay = day; p.marriedAs = id;
    this.people.set(id, spouse);
    s.partner = spouse; s.partnerId = id; s.married = true; s.engaged = false; s.marriedOn = day;
    this.log('marry', id);
    for (const n of [1, 5, 10, 15, 20, 25, 30, 40, 50, 60, 70]) {
      this.at(day + n * YEAR, () => { if (s.partner === spouse && s.married) this.log('wedding_anniversary', id, { years: n }); });
    }
    if (s.housing <= 1 && !s.inCollege) this.at(day + 20, () => { if (s.housing <= 1 && !s.inCollege) { this.leaveNest(2); if (!s.count[ID.first_apartment]) this.log('first_apartment'); } });
  }

  /** Breakup, divorce: the hazard has logged the event already. */
  endRelationship() {
    const s = this.s, p = s.partner;
    this.tag(p.id);
    p.leftOnDay = this.d;
    s.exes.push(p);
    s.partner = null; s.partnerId = null; s.inRelationship = false; s.married = false; s.engaged = false;
    if (s.y < 26 && !s.count[ID.first_heartbreak]) this.at(this.d + 2, () => { if (!s.count[ID.first_heartbreak]) this.log('first_heartbreak'); });
  }

  partnerDies() {
    const s = this.s, p = s.partner, rng = makeNpcRng(p.seed ^ 0x5bd1e995);
    this.log('partner_death', p.id, { attended: rng() < 0.98 });
    if (s.married) s.widowed = true;
    p.leftOnDay = this.d;
    s.partner = null; s.partnerId = null; s.inRelationship = false; s.married = false; s.engaged = false;
  }

  // ── Family ──────────────────────────────────────────────────────────────────

  haveChild() {
    const s = this.s, day = this.d, n = s.numBorn;
    const last = n > 0 ? this.people.get('child_0').name.last : s.sex || !s.married ? this.name.last : s.partner.name.last;
    // Two of the same sex, too old to carry one, or a man on his own: the child comes to them. It was born before, somewhere else.
    const adopted = s.partner ? s.partner.sex === s.sex || motherAge(s) > 42 : s.sex === 1 || s.y > 42, a = makeNpcRng(this.seed ^ 0x5ad09e7 ^ n * 7919), born = adopted ? day - Math.round((0.3 + a() ** 1.5 * 6.7) * YEAR) : day;
    const p = this.person(`child_${n}`, SALT.child + n, { birthDay: born, last, aliveOn: day });
    if (adopted) { p.adopted = true; p.metOnDay = day; const l = this.eventLog.get(day).at(-1); l.adopted = true; l.arrived = +((day - born) / YEAR).toFixed(1); }
    p.parentId = p.otherParentId = s.partnerId;   // the other parent, under their id at the time
    s.numBorn++; s.numChildren++; s.lastBirth = day;
    this.tag(p.id);
    this.kidList.push(p);
    const r = makeNpcRng(p.seed ^ 0x2545f491), alive = fn => () => { if (p.deathDay > this.d) fn(); };
    const at = (d, fn) => { if (d > day) this.at(d, fn); };      // what an adopted child did before, nobody here saw
    const q = makeNpcRng(p.seed ^ 0x3c6ef372);
    if (q() < 0.8) at(born + (0.95 + q() * 0.4) * YEAR, alive(() => this.log('child_first_steps', p.id)));
    if (q() < 0.55) at(born + (4.8 + q() * 3) * YEAR, alive(() => { if (s.y < 62) this.log('child_learns_bike', p.id); }));
    if (r() < 0.94) at(born + 18.1 * YEAR, alive(() => this.log('child_graduates', p.id)));
    at(born + (18.4 + r() * r() * 11) * YEAR, alive(() => { p.leftHomeOnDay = this.d; this.log('child_leaves_home', p.id); }));
    at(born + 6.2 * YEAR, alive(() => { if (s.housing !== 5) this.log('child_first_day_school', p.id); }));
    const wed = r(), wedAge = 23 + (r() + r()) * 8;
    if (wed < 0.62) at(born + wedAge * YEAR, alive(() => { p.weddingDay = this.d; this.log('child_wedding', p.id); }));
    const kids = [0, 0, 0, 1, 1, 2, 2, 2, 3, 3][Math.floor(r() * 10)];
    let age = 23 + r() * 13;
    for (let i = 0; i < kids; i++, age += 1.8 + r() * 2.5) {
      at(born + age * YEAR, alive(() => {
        const g = this.person(`grandchild_${s.nextGrandchild}`, SALT.grandchild + s.nextGrandchild++, { birthDay: this.d, last: p.name.last, aliveOn: this.d });
        g.parentId = p.id;
        this.grandList.push(g);
        s.grandchildren++;
        this.log('grandchild_born', g.id);
        this.at(g.deathDay, () => { s.grandchildren--; this.relativeDies(g); });
        const gr = makeNpcRng(g.seed ^ 0x3c6ef372); let ga = 22 + gr() * 11;
        for (let k = [0, 1, 1, 2, 2][Math.floor(gr() * 5)]; k > 0; k--, ga += 2 + gr() * 3) this.at(g.birthDay + ga * YEAR, () => {
          if (g.deathDay <= this.d) return; const n = s.nextGreat++, x = this.person(`great_grandchild_${n}`, SALT.great_grandchild + n, { birthDay: this.d, last: g.name.last, aliveOn: this.d });
          x.parentId = g.id; this.log('great_grandchild_born', x.id);
        });
      }));
    }
    this.at(p.deathDay, () => this.relativeDies(p));
  }

  adoptPet(rng) {
    const s = this.s, u = rng(), day = this.d;
    const species = u < 0.45 ? 'dog' : u < 0.8 ? 'cat' : pick(rng, ['rabbit', 'hamster', 'parrot', 'tortoise']);
    const [lo, hi] = PET_YEARS[species], id = `pet_${s.nextPet}`, seed = deriveNpcSeed(this.seed, SALT.pet + s.nextPet++);
    const age = rng() < 0.6 ? 0.2 : 0.2 + rng() * Math.min(4, lo * 0.3);
    const birthDay = day - Math.round(age * YEAR);
    const p = { id, role: id, seed, species, sex: rng() < 0.5 ? 0 : 1, birthDay, deathDay: birthDay + Math.round((lo + rng() * (hi - lo)) * YEAR),
      hairType: 0, hairColor: Math.floor(rng() * 4), eyeColor: Math.floor(rng() * 4), name: new PersonName(pick(rng, PETS), ''), metOnDay: day };
    this.people.set(id, p);
    s.pet = species === 'dog' ? 1 : species === 'cat' ? 2 : 3;
    s.petId = id;
    this.tag(id);
    this.at(p.deathDay, () => { if (s.petId === id) { s.pet = 0; s.petId = null; this.log('pet_death', id); } });
  }

  rehomePet() {
    const s = this.s;
    if (!s.petId) return;
    this.people.get(s.petId).leftOnDay = this.d;
    s.pet = 0; s.petId = null;
  }

  // ── Friends and places ──────────────────────────────────────────────────────

  gainFriend() {
    const s = this.s, day = this.d, y = s.y, spread = clamp(y * 0.18, 0.7, 11);
    const p = this.person(`friend_${s.nextFriend}`, SALT.friend + s.nextFriend++, {
      birthDay: r => day - Math.round(Math.max(2, y + (r() + r() - 1) * spread) * YEAR), aliveOn: day });
    p.metOnDay = day;
    p.spans = [[day, null]];
    s.friends.push(p.id);
    s.friendCount = s.friends.length;
    this.tag(p.id);
    this.at(p.deathDay, () => {
      if (!s.friends.includes(p.id)) return;
      this.dropFriend(p, 'death');
      this.log('friend_death', p.id, { attended: makeNpcRng(p.seed ^ 0x5bd1e995)() < 0.8 });
    });
  }

  dropFriend(p, cause) {
    const s = this.s;
    s.friends.splice(s.friends.indexOf(p.id), 1);
    s.friendCount = s.friends.length;
    p.lostOnDay = p.leftOnDay = this.d;
    p.lostCause = cause;
    p.spans[p.spans.length - 1][1] = this.d;
    if (cause !== 'death') s.lostFriends.push(p.id);
  }

  loseFriend(rng, e) {
    const s = this.s, p = this.people.get(weighted(rng, s.friends, id => Math.exp(-tieOn(this.people.get(id), this.d) / 16)));      // whom one is close to stays
    e.personId = p.id; const w = tieOn(p, this.d) < GRUDGE ? tieWhy(p, this.d) : null;
    e.cause = w ? 'quarrel' : rng() < 0.65 ? 'drifted' : 'moved'; if (w) e.why = { id: w.id, day: w.day, personId: p.id };
    if (e.cause === 'moved') e.place = pick(rng, PLACES.filter(x => x !== this.places.at(-1).name));
    this.dropFriend(p, e.cause);
  }

  /** An old friend comes back; if none of them is still alive the call reaches a new friend instead. */
  rekindle(rng) {
    const s = this.s;
    s.lostFriends = s.lostFriends.filter(id => this.people.get(id).deathDay > this.d);
    if (!s.lostFriends.length) { this.eventLog.get(this.d).at(-1).id = 'gain_friend'; return this.gainFriend(); }
    const i = s.lostFriends.indexOf(weighted(rng, s.lostFriends, id => Math.exp(tieOn(this.people.get(id), this.d) / 25))), p = this.people.get(s.lostFriends.splice(i, 1)[0]);
    delete p.lostOnDay; delete p.leftOnDay; delete p.lostCause;
    p.spans.push([this.d, null]);
    s.friends.push(p.id);
    s.friendCount = s.friends.length;
    this.tag(p.id);
  }

  moveCity(rng, e) {
    const s = this.s;
    for (const id of [...s.friends]) if (rng() < 0.3) this.dropFriend(this.people.get(id), 'moved');
    if (s.housing > 2 && rng() < 0.5) { s.housing = 2; this.add('debtLevel', -20); this.add('wealthLevel', 5); }
    let name = pick(rng, PLACES);
    if (name === this.places.at(-1).name) name = PLACES[(PLACES.indexOf(name) + 1) % PLACES.length];
    this.places.push({ day: this.d, name });
    e.place = name;
  }

  // ── The end ─────────────────────────────────────────────────────────────────

  acute(cause) { this.s.acuteUntil = this.d + 45; this.s.acuteCause = cause; }

  beginDeath(rng) {
    const s = this.s, h = s.hazard, y = s.y;
    let u = rng() * (h.birth + h.accident + h.addiction + h.cancer + h.acute + h.natural), cause;
    if ((u -= h.birth) < 0) cause = 'infant illness';
    else if ((u -= h.accident) < 0) cause = 'accident';
    else if ((u -= h.addiction) < 0) cause = 'overdose';
    else if ((u -= h.cancer) < 0) cause = 'cancer';
    else if ((u -= h.acute) < 0) cause = s.acuteCause;
    else if (y < 35) cause = 'sudden illness';
    else {
      const w = [['heart disease', 3], ['stroke', 1.1], ['pneumonia', y > 60 ? 1.3 : 0.4], ['chronic disease', s.chronicDisease ? 2.6 : 0],
        ['dementia', s.dementia ? 6 : 0], ['old age', y > 78 ? (y - 78) * 0.42 : 0]];
      let v = rng() * w.reduce((a, x) => a + x[1], 0);
      cause = w.find(x => (v -= x[1]) < 0)?.[0] ?? 'heart disease';
    }
    const sudden = cause === 'accident' || cause === 'overdose' || cause === 'heart attack' || cause === 'sudden illness' || cause === 'infant illness';
    if (!sudden && y > 16 && s.kin + (s.partner ? 1 : 0) > 0 && this.d < END_OF_SHOW - 20 && rng() < 0.7) {
      this.terminal = true;
      this.log('last_goodbye');
      this.at(this.d + 1 + rng() * 13, () => this.die(cause));
    } else this.die(cause);
  }

  die(cause) {
    this.s.alive = false; this.leaveThings();
    this.deathDay = this.d;
    this.causeOfDeath = cause;
    this.log('premature_death', null, { cause });
  }

  // ── Slow variables ──────────────────────────────────────────────────────────

  equilibria() {
    const s = this.s, t = this.traits, e = s.eq, y = s.y, d = this.d;
    if (s.depressed && d >= s.depressedUntil) s.depressed = false;
    let kin = s.numChildren;
    for (const p of this.household) if (p.birthDay <= d && p.deathDay > d) kin++;
    s.kin = kin;
    const young = s.numBorn && d - s.lastBirth < 12 * YEAR ? Math.min(s.numChildren, 3) : 0;
    const home = s.housing === 3 || s.housing === 4;
    s.active = s.housing === 5 || s.dementia ? 0.06 : (s.disabled ? 0.5 : 1) * (y < 72 ? 1 : y < 82 ? 0.6 : 0.3) * (s.cancer ? 0.3 : 1) * (s.depressed ? 0.4 : 1) * (young ? 0.85 : 1);

    const h1 = s.hobby ? HOBBY[s.hobby] : null, h2 = s.hobby2 ? HOBBY[s.hobby2] : null, fam = f => (h1 && h1.family === f ? 1 : 0) + (h2 && h2.family === f ? 0.5 : 0);
    const sport = h1 ? Math.min(19, h1.fit * (0.75 + s.hobbySkill * 0.004) + (h2 ? h2.fit * 0.5 : 0)) : 0;
    const gloom = s.warm ? 0 : s.season === 0 ? s.climate.gloom : s.season === 2 ? -1.2 : 0, swelter = s.season === 2 || s.warm ? s.climate.heat : 0;
    const O = t.openness - 0.5, C = t.conscientiousness - 0.5, N = t.neuroticism - 0.5, chef = Math.max(skillIn(s, 9), skillIn(s, 29));
    // People an event could pick before the next refresh; deaths of kin are logged and refresh, others are checked ahead.
    s.kidSmall = s.kidTeen = s.kidGrand = s.oldParent = s.ex = s.leaver = s.sib = null;
    for (const p of s.exes) if (p.deathDay > d + REFRESH) s.ex = p.id;
    if (s.coworkers.length > 1) for (const id of s.coworkers) if (this.people.get(id).deathDay > d + REFRESH) s.leaver = id;
    for (const p of this.kidList) if (p.deathDay > d) { const a = (d - p.birthDay) / YEAR; if (a > 0.3 && a < 11) s.kidSmall = p.id; else if (a > 12 && a < 24) s.kidTeen = p.id; }
    for (const p of this.grandList) if (p.deathDay > d) { const a = (d - p.birthDay) / YEAR; if (a > 3 && a < 17) s.kidGrand = p.id; }
    if (s.feudSib && this.people.get(s.feudSib).deathDay <= d) s.feudSib = null;
    s.kept.sour = null; let low = GRUDGE; for (const id of s.friends) { const p = this.people.get(id); if (p.ties) { const v = tieOn(p, d); if (v < low) { low = v; s.kept.sour = id; } } }
    for (const p of this.household) if (p.role.startsWith('sibling') && p.deathDay > d + REFRESH && d - p.birthDay > 17 * YEAR) s.sib = p.id;
    for (const p of this.elders) if (p.deathDay > d && p.livesInSince === undefined && p.leftOnDay === undefined && d - p.birthDay > 75 * YEAR) s.oldParent = p.id;

    e.fitness = clamp((y < 5 ? 48 : y < 30 ? 63 : 63 - (y - 30) * 0.58) + (t.baseHealth - 0.5) * 28 + sport
      + (t.resilience - 0.5) * 10 - (s.chronicDisease ? 7 : 0) - (s.disabled ? 18 : 0) - (s.addiction ? 12 : 0) - (s.depressed ? 6 : 0) - (s.jobCategory === 2 && s.employed ? 3 : 0), 2, 98);
    if (this.open.some(x => x.goal.id === 'get_fit')) e.fitness = Math.min(98, e.fitness + 9);
    e.health = clamp(68 + t.baseHealth * 29 - (y > 40 ? (y - 40) * 0.33 : 0) - (y > 75 ? (y - 75) * 0.5 : 0) - (s.chronicDisease ? 8 : 0) - (s.disabled ? 6 : 0)
      - (s.addiction ? 12 : 0) - (s.cancer ? 20 : 0) - (s.dementia ? 8 : 0) + (s.fitness - 50) * 0.14 + clamp((s.cooking - 40) * 0.035, -1.2, 2) - Math.max(0, s.stress - 45) * 0.2 - (s.depressed ? 4 : 0), 6, 100);
    const troubled = d - s.last[ID.affair] < 700;
    e.stress = clamp((y < 6 ? 9 : s.eduStage < 4 ? 21 : s.inCollege ? 34 : s.retired ? 17 : s.employed ? 27 + s.jobTier * 3.5 + (s.business ? 7 : 0) : 40)
      + (0.5 - t.resilience) * 30 + s.debtLevel * 0.13 + young * 2.2 + (s.chronicDisease ? 4 : 0) + (s.cancer ? 14 : 0) + (s.employed ? (t.ambition - 0.5) * 9 : 0)
      + (troubled ? 9 : 0) + N * 9 + swelter * 1.2 - (s.hobby ? 3 + s.hobbySkill * 0.02 : 0) - (s.wealthLevel > 60 ? 4 : 0) + (s.wealthLevel < 18 && s.leftNest ? 7 : 0) + (s.addiction ? 7 : 0), 1, 96);
    e.lonely = clamp(64 - Math.min(s.friendCount, 12) * 2.7 - (s.inRelationship ? 9 : 0) - (s.married ? 7 : 0) - Math.min(s.numChildren, 3) * 1.8 - (s.pet ? 4 : 0)
      - (s.employed || s.eduStage > 0 && s.eduStage < 4 ? 4 : 0) - (y < 18 ? 14 : 0) + (s.widowed ? 6 : 0) + (0.5 - t.introversion) * 6 + (s.housing === 5 ? 6 : 0) + (s.season === 0 ? s.climate.snow * 1.2 : 0) - (s.familyBond - 58) * 0.08, 0, 96);
    e.happy = clamp(53 + (t.resilience - 0.5) * 18 + (s.luck - 0.5) * 20 - (s.loneliness - 30) * 0.24 - (s.stress - 30) * 0.26 + (s.health - 70) * 0.16 + (s.inRelationship ? 4 : 0)
      + clamp((s.wealthLevel - 38) * 0.16, -7, 8) + (s.hobby ? 1 + s.hobbySkill * 0.02 : 0) - gloom * (0.6 + t.neuroticism * 0.8) - N * 7 + (s.purpose - 52) * 0.1 + (s.familyBond - 58) * 0.05 + (s.pet ? 1.5 : 0) + (s.retired ? 2 : 0) + (young ? -1 : 0) - (s.depressed ? 23 : 0) - (s.addiction ? 9 : 0)
      - (s.disabled ? 4 : 0) - (s.cancer ? 6 : 0) - (s.dementia ? 5 : 0) + (y < 13 ? 4 : 0), 2, 98);
    e.knowledge = clamp((y < 5 ? y * 2.4 : y < 18 ? 12 + (y - 5) * 2.4 + t.ambition * 14 : 36 + t.ambition * 16 + (s.inCollege ? 16 : s.eduStage === 6 ? 14 : 0) + Math.min(10, (y - 18) * 0.2))
      + fam('mind') * (2 + s.hobbySkill * 0.08) + O * 6 + C * 4 + (s.jobCategory === 2 ? 6 : 0) + (t.introversion - 0.5) * 8 + Math.min(6, s.countriesVisited) - (s.dementia ? 45 : 0), 0, 99);
    e.creativity = clamp((y < 6 ? 12 + y * 5 : 24) + s.talent * 34 + Math.min(20, (fam('art') * 16 + fam('stage') * 12 + fam('craft') * 8) * (0.7 + s.hobbySkill * 0.006)) + O * 12 + (s.jobCategory === 4 ? 15 : 0)
      - (s.dementia ? 15 : 0) - (y > 70 ? 5 : 0), 0, 99);
    e.karma = 40 + s.kindness * 22;
    e.skill = s.hobby ? (34 + this.aptitude(s.hobby) * 66) * (0.55 + 0.45 * s.active) - (s.dementia ? 25 : 0) : 0;
    e.cooking = clamp(y < 9 ? 0 : 10 + t.conscientiousness * 10 + t.openness * 12 + (s.leftNest ? 13 : 0) + (done(s, 'learn_to_cook') ? 12 : 0) + chef * 0.36 + (s.cookJob ? 26 : 0) + (young ? 4 : 0) - (s.dementia ? 30 : 0), 0, 99);
    e.bond = clamp(38 + t.agreeableness * 22 + Math.min(kin, 5) * 3.4 + (y < 12 ? 16 : y < 19 ? -5 : 0) + (s.married ? 5 : 0) - Math.min(4, this.places.length - 1) * 2.5 - (s.everDivorced ? 5 : 0) - (s.addiction ? 10 : 0)
      - (s.partner || kin ? 0 : 24) - (s.dementia ? 6 : 0), 0, 100);
    e.purpose = clamp(35 + t.conscientiousness * 12 + young * 4 + (s.employed ? 4 + s.jobTier * 3 + (s.business ? 5 : 0) : y >= 18 && !s.retired && !s.inCollege ? -8 : 0) + s.hobbySkill * 0.11 + Math.min(this.open.length, 2) * 4
      + (s.karma - 50) * 0.2 + (y < 18 ? 8 : 0) - (s.retired && !s.hobby ? 7 : 0) - (s.depressed ? 18 : 0) - (s.addiction ? 8 : 0) - (s.dementia ? 14 : 0), 2, 99);
    const income = s.employed ? s.incomeLevel : s.retired ? s.pension : s.inCollege ? s.parentWealth * 0.35 : 5;
    e.wealth = !s.leftNest ? s.parentWealth
      : clamp(income * 0.88 + (s.married ? s.partnerIncome * 0.32 : 0) + (home ? 7 : 0) + (s.luck - 0.5) * 8 + C * 15 - young * 2.5 - s.debtLevel * 0.1 - (s.addiction ? 12 : 0) + 4, 0, 98);
    s.kWealth = !s.leftNest ? 0.002 : e.wealth > s.wealthLevel ? 0.0006 : s.employed ? 0.0005 : s.retired ? 0.00022 : 0.0012;
    s.kDebt = 0.00012 + Math.max(0, income - 10) * 0.000012;
  }

  /**
   * Advance days [d, end) in which nothing scheduled happens and rates are constant: relax the slow
   * variables, draw the daily number, pack the state. Returns the day whose draw fell under `total`
   * (that day is relaxed but not packed), or -1. Locals and an inlined PRNG keep this loop cheap.
   */
  glide(d, end, total) {
    const s = this.s, e = s.eq, buf = this.buf, seed = this.seed >>> 0;
    const eHealth = e.health, eFit = e.fitness, eStress = e.stress, eLonely = e.lonely, eHappy = e.happy;
    const eKno = e.knowledge, eCre = e.creativity, eKarma = e.karma, eWealth = e.wealth, kWealth = s.kWealth, kDebt = s.kDebt, eSkill = e.skill, eCook = e.cooking, eBond = e.bond, ePurpose = e.purpose;
    const employed = s.employed, target = s.incomeTarget, borrowing = !employed && s.leftNest && !s.retired && !s.inCollege;
    let health = s.health, fit = s.fitness, stress = s.stress, lonely = s.loneliness, happy = s.happiness, kno = s.knowledge,
      cre = s.creativity, karma = s.karma, fame = s.fame, wealth = s.wealthLevel, debt = s.debtLevel, income = s.incomeLevel, skill = s.hobbySkill, cook = s.cooking, bond = s.familyBond, purpose = s.purpose;
    let hit = -1;
    packState(buf, d * FIELDS, s);
    for (let o = d * FIELDS, first = o; d < end; d++, o += FIELDS) {
      health += (eHealth - health) * 0.008;
      fit += (eFit - fit) * 0.005;
      stress += (eStress - stress) * 0.012;
      lonely += (eLonely - lonely) * 0.006;
      happy += (eHappy - happy) * 0.012;
      kno += (eKno - kno) * 0.003;
      cre += (eCre - cre) * 0.002;
      karma += (eKarma - karma) * 0.0006;
      fame -= fame * 0.0012;
      skill += (eSkill - skill) * 0.0008;
      cook += (eCook - cook) * 0.001;
      bond += (eBond - bond) * 0.002;
      purpose += (ePurpose - purpose) * 0.004;
      wealth += (eWealth - wealth) * kWealth;
      debt -= debt * kDebt;
      if (employed) income += (target - income) * 0.002;
      else if (borrowing && wealth < 22) debt = Math.min(100, debt + 0.02);

      let z = splitmix32(seed ^ Math.imul(d, 0x9e3779b9));        // first draw of makeRng(seed, d)
      z = (z + 0x6D2B79F5) | 0;
      const a = z;
      z = Math.imul(a ^ (a >>> 15), 1 | a);
      z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
      if (((z ^ (z >>> 14)) >>> 0) / 4294967296 < total) { hit = d; break; }

      if (o !== first) for (let i = 0; i < FIELDS; i++) buf[o + i] = buf[first + i];
      buf[o + F_HEALTH] = health; buf[o + F_FITNESS] = fit; buf[o + F_STRESS] = stress; buf[o + F_LONELY] = lonely;
      buf[o + F_HAPPY] = happy; buf[o + F_KNOWLEDGE] = kno; buf[o + F_CREATIVITY] = cre; buf[o + F_KARMA] = karma;
      buf[o + F_FAME] = fame; buf[o + F_WEALTH] = wealth; buf[o + F_DEBT] = debt; buf[o + F_INCOME] = income;
      buf[o + F_SKILL] = skill; buf[o + F_COOKING] = cook; buf[o + F_BOND] = bond; buf[o + F_PURPOSE] = purpose;
    }
    s.health = health; s.fitness = fit; s.stress = stress; s.loneliness = lonely; s.happiness = happy; s.knowledge = kno;
    s.creativity = cre; s.karma = karma; s.fame = fame; s.wealthLevel = wealth; s.debtLevel = debt; s.incomeLevel = income;
    s.hobbySkill = skill; s.cooking = cook; s.familyBond = bond; s.purpose = purpose;
    if (employed && income > s.peakIncome) s.peakIncome = income;
    return hit;
  }

  /** Fill the table of what could happen now. Returns the summed daily hazard. */
  refreshHazards() {
    const s = this.s, t = this.traits, d = this.d, y = s.y, age = Math.floor(y);
    let total = 0, n = 0;
    if (this.terminal) return 0;
    if (age !== this.nearAge) {      // once a year: drop what this age, or an earlier day, rules out
      this.nearAge = age;
      this.near = [];
      HAZARDS.forEach((h, i) => { if (h.from < age + 1 && h.to >= age && !(h.once && s.count[h.idx])) this.near.push(i); });
    }
    const { near, boost, drawn, cum, live } = this, { count, last } = s;
    for (let j = 0; j < near.length; j++) {
      const i = near[j], idx = H_IDX[i];
      if (H_ONCE[i] && count[idx] > 0 || d - last[idx] < H_GAP[i] || y < H_FROM[i] || y > H_TO[i]) continue;
      if (!drawn[i]) continue; const r = RATES[i](s, t) * boost[i] * drawn[i];
      if (r > 0) { total += r / YEAR; cum[n] = total; live[n++] = i; }
    }
    return total;
  }

  setDay(d) { const s = this.s, doy = (this.birthDoy + d) % 365; this.d = d; s.day = d; s.y = d / YEAR; s.season = doy < 60 || doy >= 335 ? 0 : doy < 152 ? 1 : doy < 244 ? 2 : 3; }

  // ── Main loop ───────────────────────────────────────────────────────────────

  run() {
    const s = this.s;
    let total = 0;
    for (let d = 0; s.alive;) {
      this.setDay(d);
      if (this.busy[d]) { for (const fn of this.agenda.get(d)) { if (s.alive) fn(); } this.settle(); }
      if (d === END_OF_SHOW && s.alive) this.die('old age');
      if (!s.alive) { packState(this.buf, d * FIELDS, s); break; }

      if (this.dirty || d % REFRESH === 0) {
        this.dirty = false;
        if (!this.terminal) { this.practise(); this.checkGoals(); }
        this.dirty = false;
        this.equilibria();
        total = this.refreshHazards();
      }
      let end = d + 1;
      const limit = Math.min(d - (d % REFRESH) + REFRESH, END_OF_SHOW);
      while (end < limit && !this.busy[end]) end++;

      const hit = this.glide(d, end, total);
      if (hit < 0) { d = end; continue; }
      this.setDay(hit);
      this.happen(makeRng(this.seed, hit)); this.settle();
      packState(this.buf, hit * FIELDS, s);
      d = hit + 1;
    }
    return this;
  }

  /** Today's draw fell under the total hazard: find which event it was. */
  happen(rng) {
    const u = rng();
    let i = 0;
    while (this.cum[i] <= u) i++;
    const h = HAZARDS[this.live[i]];
    this.dirty = true;
    if (h.id === 'premature_death') return h.run(this, rng);
    if (h.when) return this.await(h);
    const e = this.log(h.id);
    if (h.run) h.run(this, rng, e);
    if (h.id === 'affair' || h.id === 'reconciliation') this.tag(this.s.partnerId);
  }

  /** The first day from today on which the weather fits, within h.span days; otherwise nothing happens. */
  await(h) {
    const s = this.s;
    s.last[h.idx] = this.d;          // no second attempt during the gap
    for (let k = 0; k < h.span; k++) {
      if (!h.when(dayWeather(this.seed, this.d + k), s)) continue;
      const happen = () => {
        if (this.terminal || h.once && s.count[h.idx] || h.calm && (s.sick || this.d - s.hurt < 16)) return;
        const e = this.log(h.id);
        if (h.run) h.run(this, makeNpcRng(deriveNpcSeed(this.seed, SALT.late + this.d)), e);
      };
      return k ? this.at(this.d + k, happen) : happen();
    }
    s.last[h.idx] = this.d - h.gap + 80;      // try again later
  }
}

/**
 * Simulate a full life from masterSeed.
 *
 * @param {number} masterSeed - uint32 integer
 * @returns {{
 *   masterSeed: number,
 *   traits:   { sex:number, introversion:number, ambition:number, resilience:number, baseHealth:number },
 *   buf:      Float32Array,   // DAYS * FIELDS packed state; read with getDay()
 *   eventLog: Map<number, Array<{id:string, personId?:string, attended?:boolean, cause?:string,
 *             level?:'school'|'college'|number, years?:number, hobby?:number, goal?:string, place?:string, dish?:string, vehicle?:string, rank?:number, ...}>>,   // keys in ascending order
 *   people:   Map<string, object>,  // everyone ever met; see peopleOn() for who is around on a day
 *   deathDay: number,               // day of 'premature_death'; buf has alive = 0 from here on
 *   causeOfDeath: string,
 *   name:     { first:string, last:string },   // also prints as "First Last", like every person's name
 *   jobs:     Array<{ from, to, category, tier, title, fullTitle, promoted? }>,  // to is null if held at death
 *   places:   Array<{ day, name }>, // towns lived in
 *   parentWealth: number,
 *   goals:    Array<{ id, name, icon, setDay, doneDay, droppedDay }>,   // 1-4; at most one of the two dates is set
 *   quirks:   Array<{ id, name }>,  // two or three, for life
 *   countries: string[],            // visited, in order
 *   marks:    Array<{ id, day, event, personId?, theme, pull, moves, text, recall, faced }>,   // what they never forget; traitsOn(life, day) in stories.js
 *   heirlooms: Array<{ kind, name, made?, history: [{ day, holder, text }] }>,                // holder: 'star', 'lost', 'gone' or a person id
 *   collects: string,               // what a collector here collects
 * }}
 */
/** `who` = { first, last, sex, known }: the star's name and sex when somebody chose them (names.js); the family takes the last name. */
export function simulateLife(masterSeed, who) {
  const l = new Life(masterSeed, who).run();
  return { masterSeed, traits: l.born, marks: l.marks, heirlooms: l.heirlooms, buf: l.buf, eventLog: l.eventLog, people: l.people, deathDay: l.deathDay, causeOfDeath: l.causeOfDeath,
    name: l.name, jobs: l.jobs, places: l.places, goals: l.goals, quirks: l.quirks, countries: l.seen.countries, collects: l.collects, parentWealth: l.s.parentWealth };
}
