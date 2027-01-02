// scenario.js — tells the story teller where we are. The model learnt from very simple children's stories, so a scene becomes the
// beginning of one: who, where, what they do, what happened lately; then only a quotation mark is missing. What we learnt (docs/STORY.md):
// - Names it never met make it talk to strangers. So the people get names from its own stories, and their own names back afterwards.
// - It keeps to the subject when it is told the subject twice: in a summary with three words to use, and in the story itself.
// Pure: runs in the page, in a worker and in Node (scripts/check-story.mjs).

import { inTheme } from '../stories.js';

const BOYS = ['Tom', 'Ben', 'Max', 'Jack', 'Sam', 'Tim'], GIRLS = ['Lily', 'Anna', 'Mia', 'Sue', 'Sara', 'Lucy'];
/** Everybody else from the stories. They are not in this one. */
const STRANGERS = 'Timmy Benny Billy Bobby Jimmy Johnny Tommy Danny Bob John Joe Jim Mike Peter Paul Mark Fred Leo Jake Charlie Harry Toby Alex Buddy Spot Fluffy Rex Teddy Mary Jane Jenny Jill Amy Emma Ella Ellie Molly Polly Daisy Rose Lila Lola Lisa Betty Kitty Maggie Susie Sally Sarah Annie Lucky Whiskers Mittens Jessica Jen Kate Katie Beth Zoe Emily Sophie Bella Ruby Clara Grace Hannah Olivia Rosie Nancy Brownie Oliver Eli Adam Andy Dave David Nick Pete Roger Steve Will Ted Ron Ken Bill Ray Roy Carl Marcy Mandy Tina Lena Nina Dora Fiona Freddy Jackie Jerry Terry Larry Henry Simon Jose Maria Mr Mrs Miss Ms'.split(' ');
/** Words of the nursery. Two grown-ups have no use for them. */
const NURSERY = 'mommy Mommy daddy Daddy mom Mom dad Dad mum Mum momma mama Mama papa toy toys doll dolls kid kids teddy princess fairy monster dragon dinosaur playground swing slide teacher unicorn girl girls boy boys puppy kitty bunny buddy naughty castle witch prince sandbox game games playing pal nap friend friends'.split(' ');
const DARK = 'kill killed die gun knife blood'.split(' ');

const PLACE = { 'home/kitchen': 'in the kitchen', 'home/living_room': 'in the living room', 'home/bedroom': 'in the bedroom', 'home/nursery': 'in the baby’s room', 'home/children_room': 'in the bedroom', 'home/yard': 'in the garden', 'home/dining_room': 'at the big table', 'home/bathroom': 'in the bathroom', 'home/garage': 'in the garage', 'home/attic': 'in the attic', 'home/desk': 'at a desk at home', 'home/balcony': 'on the balcony', 'home/basement': 'in the basement', 'home/hobby_room': 'in a room full of tools', 'home/laundry': 'next to the washing machine', 'home/treehouse': 'in the tree house', 'home/hallway': 'at the front door', friend_home: 'at a friend’s house', street: 'on the street', neighborhood: 'on the street near home', transit: 'on the bus', car: 'in the car', beach: 'at the beach', park: 'in the park', office: 'at work in a big office', 'office/conference': 'in a meeting at work', factory: 'at work in a factory', airplane: 'on a plane high in the sky', airport: 'at the airport', boat: 'on a boat', train: 'on a train', train_station: 'at the train station', hospital: 'in the hospital', 'hospital/room': 'in the hospital', 'hospital/delivery': 'in the hospital', doctor_office: 'at the doctor’s', therapy_office: 'in a quiet room with two chairs', cemetery: 'at a quiet place with many flowers and stones', chapel: 'in the church', farm: 'on a farm', stadium: 'at a big game', rooftop: 'on the roof', mountain: 'on a mountain', campsite: 'next to a tent in the woods', forest: 'in the forest', lake: 'at the lake', river: 'by the river', pier: 'at the end of a long pier', harbour: 'at the harbour', ski_slope: 'on a hill full of snow', desert: 'in the hot desert', hot_spring: 'in a pool of warm water', allotment: 'in the vegetable garden', bike_path: 'on a path for bikes', lighthouse: 'at the lighthouse', countryside: 'in the green fields', city_square: 'in the middle of the city', concert: 'at a big concert', music_room: 'in a room full of music', nightclub: 'at a loud party', karaoke: 'at a singing party', gym: 'at the gym', bar: 'in a bar', cafe: 'in a small cafe', cafeteria: 'at lunch', restaurant: 'in a restaurant', restaurant_kitchen: 'in a hot kitchen at work', cinema: 'at the movies', theatre: 'in the theatre', museum: 'in a museum', casino: 'in a room full of lucky machines', arcade: 'in a room full of games', supermarket: 'in the store', store: 'in the store', market: 'at the market', bookshop: 'in a shop full of books', library: 'in the library', swimming_pool: 'at the pool', amusement_park: 'at the fair', zoo: 'at the zoo', aquarium: 'in front of a big fish tank', community_hall: 'in a big hall', salon: 'at the hair salon', barber: 'at the barber’s', dentist: 'at the dentist’s', vet: 'at the animal doctor’s', bakery: 'in the bakery', post_office: 'at the post office', bank: 'at the bank', courthouse: 'in front of the judge', police_station: 'at the police station', fire_station: 'at the fire station', laundromat: 'next to the washing machines', bowling: 'at the bowling place', ice_rink: 'on the ice', dance_studio: 'in a room for dancing', pottery_studio: 'in a room full of clay pots', climbing_gym: 'at a high wall for climbing', mechanic: 'in a garage full of cars', warehouse: 'at work among many boxes', call_center: 'at work with many phones', job_site: 'at work on a new house', workshop: 'at work in a workshop', studio: 'in a studio', newsroom: 'at work at the newspaper', daycare: 'at the daycare', gas_station: 'at the gas station', hotel: 'in a hotel', 'abroad/city': 'in a far away city', 'abroad/temple': 'at an old temple far away', garden_center: 'in a shop full of plants', festival: 'at the festival', venue: 'at a big party', care_home: 'in a home for old people', observatory: 'at a place to look at the stars', polling_station: 'at the place where people vote', ambulance: 'in the ambulance', lift: 'in a small lift that did not move', 'dorm/room': 'in a small room at school' };
const placeOf = l => PLACE[l] || (/^(school|university)/.test(l) ? 'at school' : /^home/.test(l) ? 'at home' : `in the ${l.split('/').pop().replace(/_/g, ' ')}`);

/** What is going on, from the name of the scene. First match wins: regex ¦ sentence ¦ words to reach for. {a} the star, {b} the other one. */
const ACT = `
^relive_ ¦ {a} thought of something that happened a long time ago. ¦ remember, old, miss
^heirloom_lost ¦ {a} had lost an old thing and looked for it. ¦ lost, find, look
^heirloom_ ¦ There was a very old thing that belonged to the family. ¦ old, keep, careful
^money_ ¦ They talked about money. ¦ money, pay, promise
^(made_up|helped_through|favour_returned) ¦ They were good friends and helped each other. ¦ help, sorry, thank
^(sleep|nap)|_nap$ ¦ It was time to sleep. ¦ sleep, bed, dream
bad_dream ¦ {a} had a bad dream. ¦ dream, scared, dark
wake_up|insomnia ¦ {a} was in bed and could not sleep. ¦ bed, sleep, morning
bathroom|teeth|shower|bath ¦ {a} washed in warm water. ¦ water, soap, clean
pancake ¦ {a} made pancakes. ¦ pancakes, sweet, hungry
bread|dough|bak(e|ing)|cookie ¦ {a} baked something and it smelled good. ¦ bread, oven, smell
cake|birthday|candle ¦ There was a cake with candles. ¦ cake, candle, wish
burn|smoke ¦ The food was burning and there was smoke. ¦ smoke, burn, pan
cook|kitchen|recipe|soup ¦ {a} was cooking food. ¦ cook, pot, spoon
breakfast ¦ They ate breakfast. ¦ breakfast, egg, bread
lunch|dinner|eat_|supper|picnic|barbecue ¦ They ate together. ¦ eat, food, hungry
coffee|tea_|_tea|drink ¦ {a} had a hot cup. ¦ cup, hot, drink
wine|toast|bar_ ¦ They had a drink and laughed. ¦ drink, glass, laugh
dish|clean|vacuum|tidy|sweep ¦ {a} cleaned the floor. ¦ clean, dirty, dust
laundry|iron|fold ¦ {a} washed the clothes. ¦ clothes, wash, sock
garden|plant|tomato|weed|allotment|pumpkin ¦ {a} worked in the garden with the plants. ¦ garden, plant, grow
dog|walk_pet ¦ {a} had a dog that liked to run. ¦ dog, run, bark
cat ¦ There was a cat, and it did what it wanted. ¦ cat, soft, sleep
pet ¦ {a} had a pet that needed love. ¦ pet, feed, love
fish(ing)?|catch|bait ¦ {a} was fishing and waited for a fish. ¦ fish, water, wait
bird ¦ {a} looked at a small bird in a tree. ¦ bird, tree, wing
bee|hive|honey ¦ {a} took care of the bees. ¦ bee, honey, sweet
telescope|star|meteor|astro|eclipse ¦ {a} looked at the stars. ¦ star, moon, sky
northern ¦ There were green lights in the sky. ¦ light, sky, green
camp|tent|fire_ ¦ They sat next to a small fire. ¦ fire, tent, dark
hike|mountain|summit|trail ¦ They went up a high mountain. ¦ mountain, high, view
beach|sand|sea_|wave ¦ They looked at the sea. ¦ sea, sand, wave
swim|pool ¦ {a} went for a swim. ¦ swim, water, wet
boat|sail|cruise|harbour|ferry ¦ They looked at the boats. ¦ boat, water, wind
ski|sled|snow|ice ¦ There was a lot of snow and ice. ¦ snow, cold, ice
rain|umbrella|puddle ¦ It rained and they got wet. ¦ rain, wet, cloud
storm|thunder|power_outage ¦ There was a big storm and the lights went out. ¦ storm, dark, loud
heat|hot_ ¦ It was very, very hot. ¦ hot, sun, ice
bike|cycle|cycling ¦ {a} rode a bike. ¦ bike, fast, ride
run_|jog|marathon|race ¦ {a} ran a long way. ¦ run, fast, tired
football|goal|match|tennis|ball|bowling ¦ There was a game, and {a} wanted to win. ¦ ball, win, team
gym|yoga|stretch|exercise ¦ {a} wanted to be strong. ¦ strong, tired, jump
climb ¦ {a} climbed up very high. ¦ climb, high, fall
danc ¦ They danced to the music. ¦ dance, music, spin
guitar|piano|band|song|sing|music|concert|record|choir|lullaby ¦ There was music, and {a} liked the song. ¦ song, music, sing
paint|draw|easel|art|sketch ¦ {a} painted a picture. ¦ paint, picture, blue
pot(tery)?_|clay|glaze ¦ {a} made a pot out of clay. ¦ clay, pot, round
knit|sew|yarn|wool ¦ {a} made a warm scarf. ¦ scarf, warm, wool
wood|carv|hammer|shelf|fix|repair|build|renovat|drill ¦ {a} fixed something with a hammer. ¦ fix, hammer, broken
train ¦ {a} liked the little trains. ¦ train, track, fast
photo|picture|album ¦ They looked at old pictures. ¦ picture, old, remember
magic|trick ¦ {a} knew a magic trick. ¦ magic, trick, hat
chess|cards|board_game|puzzle ¦ They played a hard game with small pieces. ¦ game, win, think
game|arcade|console ¦ They played a game. ¦ game, win, button
collect|stamp|coin ¦ {a} had a box full of small treasures. ¦ box, treasure, shiny
write|memoir|letter|diary|poem|story ¦ {a} was writing a story. ¦ write, paper, story
read|book|library ¦ {a} was reading a good book. ¦ book, read, page
tv|movie|cinema|film|cartoon ¦ They watched a movie. ¦ movie, watch, funny
news|phone|call_|_call|text_ ¦ {a} looked at the phone. ¦ phone, call, talk
email|reply_all|computer|laptop|remote ¦ {a} worked on the computer. ¦ computer, work, button
interview ¦ {a} wanted the new job very much. ¦ job, nervous, work
promotion|award|prize|trophy ¦ {a} won a prize and was proud. ¦ prize, proud, win
boss|meeting|office|work_|job|shift ¦ {a} had a lot of work to do. ¦ work, busy, tired
commute|bus|drive|car_|traffic|road ¦ They were on the way, and the road was long. ¦ road, car, slow
plane|airport|suitcase|pack|luggage|vacation|hotel|trip|abroad|travel ¦ They were on a trip, far from home. ¦ trip, bag, far
shop|store|market|supermarket|grocer ¦ They were buying things. ¦ buy, money, bag
money|bank|bill|tax|debt|receipt|budget ¦ {a} counted the money. ¦ money, count, pay
move|box|new_home|apartment|house_|key ¦ They had a new home with many boxes. ¦ home, box, key
hair|barber|salon ¦ {a} got a haircut. ¦ hair, short, mirror
tattoo ¦ {a} got a picture on the arm. ¦ arm, picture, hurt
dentist|tooth|braces|wisdom ¦ {a} had a tooth that hurt. ¦ tooth, hurt, mouth
hospital|surgery|nurse|ward|recover|physio ¦ {a} was sick and had to stay in bed. ¦ doctor, better, bed
sick|fever|poison|chickenpox|cold_ ¦ {a} was sick. ¦ sick, soup, better
doctor|blood|check ¦ {a} went to see the doctor. ¦ doctor, healthy, help
therapy ¦ {a} wanted to talk about sad things. ¦ sad, talk, better
funeral|grave|mourn|remembrance|wake ¦ They thought of somebody they loved, who was gone. ¦ miss, love, flower
goodbye|last_|farewell|parting ¦ It was time to say goodbye. ¦ goodbye, miss, door
breakup|divorce|separat ¦ They did not love each other any more. ¦ sorry, sad, leave
argument|fight|quarrel|feud|row|fallout ¦ They were angry with each other. ¦ angry, sorry, wrong
sorry|truce|peace|make_up|reconcil ¦ They wanted to be good to each other again. ¦ sorry, forgive, hug
kiss|date|crush|flirt|romance ¦ {a} liked {b} very much. ¦ like, smile, shy
propos|engag|ring_ ¦ {a} had a ring in a small box. ¦ ring, love, yes
wedding|marry|bride|honeymoon|vow ¦ It was a wedding, and everybody was happy. ¦ wedding, dance, love
baby|newborn|crib|diaper|feeding|stroller ¦ There was a little baby. ¦ baby, sleep, small
grand ¦ {a} was with the family. ¦ family, love, visit
homework|exam|study|spelling|math|test|class|school|lecture|teacher ¦ {a} had to learn something hard. ¦ learn, hard, school
graduat|cap_ ¦ School was over at last. ¦ proud, school, hat
playground|sandbox|swing|slide ¦ They played outside. ¦ play, swing, high
toy|block|doll|pretend|fort ¦ They built something out of blocks. ¦ build, tall, block
kite ¦ They had a kite in the wind. ¦ kite, wind, fly
zoo|aquarium|animal|horse|cow|sheep|farm ¦ They looked at the animals. ¦ animal, big, eat
museum|exhibit|statue ¦ They looked at very old things. ¦ old, look, strange
fair|carousel|coaster|festival|fireworks ¦ There were lights and music and rides. ¦ light, ride, loud
halloween ¦ They wore funny clothes and looked for candy. ¦ candy, scary, funny
xmas|christmas|gift|present|holiday ¦ There were gifts for everybody. ¦ gift, open, surprise
new_year|midnight ¦ It was the last night of the year. ¦ year, wish, night
party|guest|surprise ¦ There was a party. ¦ party, dance, friend
neighbo ¦ The neighbor came to talk. ¦ neighbor, door, help
ghost|attic|noise ¦ There was a strange noise. ¦ noise, scared, dark
lost|wallet|search|poster ¦ {a} had lost something and looked for it. ¦ lost, find, look
found|treasure ¦ {a} found something. ¦ find, surprise, old
lottery|casino|lucky|jackpot ¦ {a} felt lucky. ¦ lucky, money, win
burgl|robb|police|arrest|jail ¦ The police came. ¦ police, safe, scared
court|judge|law|jury ¦ They had to tell the truth. ¦ truth, judge, honest
protest|strike|vote ¦ Many people wanted a change. ¦ people, change, sign
crash|accident|ambulance ¦ There was an accident, and it was scary. ¦ scared, help, hurt
church|pray|temple|monk|meditat ¦ It was very quiet, and they were quiet too. ¦ quiet, peace, thank
window|sit_|porch|bench|think|stare|alone|dark ¦ {a} sat and looked out of the window. ¦ window, quiet, think
walk|stroll|pier|street ¦ They went for a long walk. ¦ walk, slow, tree
volunteer|help|rescue ¦ They helped other people. ¦ help, kind, people`.trim().split('\n').map(r => { const [re, does, words] = r.split(' ¦ '); return { re: new RegExp(`(^|_)(${re})`), does, words: words.split(', ') }; });
const POSE = [[/eat/, '{a} ate.', 'eat, food, hungry'], [/drink/, '{a} drank something warm.', 'cup, drink, warm'], [/hug/, '{a} gave {b} a big hug.', 'hug, love, warm'], [/cry/, '{a} was crying.', 'sad, cry, tears'], [/dance|cheer/, 'They were very happy.', 'happy, jump, best'], [/walk/, 'They went for a walk.', 'walk, slow, tree'], [/run/, '{a} was running.', 'run, fast, tired'], [/hammer|carry|work/, '{a} was working hard.', 'work, busy, heavy'], [/clean|sweep/, '{a} cleaned up.', 'clean, dirty, dust'], [/drive/, '{a} was driving.', 'car, road, fast'], [/wave/, '{a} waved.', 'hello, happy, see'], [/think/, '{a} was thinking.', 'think, quiet, idea']];

/** What happened lately. regex ¦ sentence. The day itself: as it is. Later: "A few days ago, …" */
const NEWS = `
sibling_born ¦ {a} got a new baby in the family
first_day_school|kindergarten_start ¦ {a} went to a new school
lost_tooth ¦ {a} lost a tooth
learn_bike ¦ {a} learned to ride a bike
bully ¦ a bigger child was mean to {a}
first_crush|first_kiss|meet_partner|blind_date ¦ {a} met somebody very nice
heartbreak|breakup|proposal_rejected ¦ somebody broke {a}’s heart
exam_failure|goal_dropped|business_failure ¦ {a} tried something hard and it did not work
scholarship|award|prize|win|patent|goal_reached|lifelong_dream|milestone|promotion|business_success ¦ {a} did something great and was proud
graduat ¦ {a} was done with school
college|study_abroad|night_class ¦ {a} started to learn new things
engagement ¦ {a} said yes to a ring
^marry|honeymoon|_wedding$ ¦ there was a big wedding
divorce|separat ¦ {a}’s marriage was over
partner_death|family_member_death|child_death|friend_death|funeral ¦ somebody {a} loved had died
pet_death|lost_pet ¦ {a}’s pet was gone
first_child|subsequent_child|birth$ ¦ {a} had a new baby
grandchild_born ¦ {a} got a grandchild
child_leaves_home ¦ {a}’s child had moved out
adopt_pet|pet_found ¦ {a} had a new pet at home
gain_friend|best_friend|rekindled ¦ {a} had found a good friend
lose_friend|quarrel|fallout|feud ¦ {a} had a fight with a friend
move_|first_apartment|buy_home|housewarming|move_in ¦ {a} had moved to a new home
buy_car ¦ {a} had a new car
bankruptcy|hardship|crash$|scam|pay_cut|tax ¦ {a} lost a lot of money
windfall|lottery|inheritance|found_money ¦ {a} got a lot of money
first_job|new_job|career_change|internship ¦ {a} had a new job
job_loss|fired ¦ {a} lost the job
burnout|depression ¦ {a} was tired and sad all the time
retire ¦ {a} did not have to work any more
vacation|cruise|road_trip|ski_trip|trip ¦ {a} came back from a long trip
injury|accident|broken_bone|car_crash ¦ {a} got hurt
illness|surgery|cancer_diag|heart_attack|stroke|kidney|poison|chickenpox ¦ {a} was very sick
remission|recovery ¦ {a} was healthy again
fire$|disaster|storm|burglary|outage ¦ something bad happened to {a}’s house
tattoo|haircut|grey_hair|glasses|braces|hearing ¦ {a} looked a little different
sail|own_boat|canoe|ferry|scuba|whale ¦ {a} had been out on the sea in a boat
swim|surf ¦ {a} had been in the cold water
balloon|flight|flying|skydive ¦ {a} had been high up in the sky
climb|wall$|zip_line|hike ¦ {a} had climbed up very high
pumpkin|allotment|honey|bee_ ¦ {a}’s garden was doing very well
tree ¦ there was a tree that {a} loved
band_|form_band|busking|choir|karaoke|recital ¦ {a} had made music with friends
play$|opening_night|comedy|open_mic|film_|puppet|magic ¦ {a} had stood on a stage
dance ¦ {a} had learned to dance
circus|opera|cinema|ballet|museum ¦ {a} had seen a wonderful show
fossil ¦ {a} had found a very old stone
bird ¦ {a} had seen a rare bird
tadpole|snail|hamster|goldfish|goose|sheep|horse|dog|shelter ¦ something funny had happened with an animal
den_|fort|sandcastle|snowman|cabin|clock|old_car|railway ¦ {a} had built something with both hands
soup_kitchen|cleanup|repair|reading_aloud ¦ {a} had helped a lot of people
quiz|games|escape|bowling|murder ¦ {a} had played a game and laughed a lot
pen_pal|bottle|wrong_number ¦ {a} had a letter from a stranger
missed|lost_luggage|wrong_train|airport|flood|smoke|parking|wasp ¦ {a} had a very silly day
cousin|recipe|village|family_ ¦ the whole family had come together
new_hobby|instrument ¦ {a} started something new and loved it`.trim().split('\n').map(r => { const [re, s] = r.split(' ¦ '); return { re: new RegExp(re), s }; });
const HOBBY = { painting: 'to paint pictures', guitar: 'to play the guitar', gardening: 'the garden', running: 'to run', reading: 'to read books', chess: 'to play chess', fishing: 'to catch fish', photography: 'to take pictures', cooking: 'to cook', woodwork: 'to make things out of wood', gaming: 'to play games', dancing: 'to dance', cycling: 'to ride a bike', swimming: 'to swim', climbing: 'to climb', skiing: 'the snow', yoga: 'to be quiet', football: 'to kick a ball', tennis: 'to play ball', surfing: 'the waves', hiking: 'to walk in the hills', birdwatching: 'to watch birds', astronomy: 'to look at the stars', beekeeping: 'bees', pottery: 'to make pots', knitting: 'to make warm scarves', sewing: 'to make clothes', model_trains: 'little trains', baking: 'to bake', piano: 'to play the piano', singing: 'to sing', theatre: 'to be on a stage', writing: 'to write stories', collecting: 'to collect small things', magic: 'magic tricks', motorbikes: 'loud bikes' };
/** Long scenes wander: from the second round on, people talk about something else for a while. sentence ¦ words; ≥: from this age, 2: only with company */
const TALK = `
They talked about the old days. ¦ remember, old, young ¦ 30
They talked about the next summer. ¦ summer, trip, sea ¦ 6
They talked about a strange dream. ¦ dream, fly, night ¦ 4
They talked about the neighbor. ¦ neighbor, loud, door ¦ 12
They talked about money. ¦ money, save, buy ¦ 20
They talked about something they had lost. ¦ lost, find, key ¦ 8
They talked about a secret. ¦ secret, tell, promise ¦ 6
They talked about a big plan. ¦ plan, build, together ¦ 14
They talked about the best meal ever. ¦ best, food, sweet ¦ 5
They talked about getting old. ¦ old, slow, hair ¦ 40
They talked about a song. ¦ song, sing, music ¦ 5
They heard a strange noise. ¦ noise, hear, dark ¦ 4
They saw a bird on the window. ¦ bird, window, wing ¦ 3
They talked about the moon. ¦ moon, high, light ¦ 4
They talked about what they were afraid of. ¦ scared, dark, brave ¦ 6
They talked about a joke. ¦ funny, laugh, joke ¦ 6
They talked about love. ¦ love, heart, always ¦ 15
They talked about work. ¦ work, busy, boss ¦ 20
They talked about being kind. ¦ kind, help, people ¦ 6
They talked about a long walk. ¦ walk, tree, far ¦ 10
They saw that a lamp in the sky fell down. ¦ light, sky, fall ¦ 18
They felt that somebody was looking at them. ¦ look, eye, behind ¦ 18`.trim().split('\n').map(r => { const [s, w, n] = r.split(' ¦ '); return { s, words: w.split(', '), from: +n }; });
/** What a life has left in somebody (MARKS and GRIEF in stories.js). mark ¦ sentence ¦ words ¦ how it is told when it is over */
export const STAYS = new Map(`
fear_water ¦ {a} was afraid of deep water. ¦ water, scared, deep ¦ {a} was not afraid of the water any more.
fear_dogs ¦ {a} was afraid of dogs. ¦ dog, scared, bite ¦ {a} was not afraid of dogs any more.
fear_heights ¦ {a} was afraid of high places. ¦ high, scared, fall ¦ {a} was not afraid of high places any more.
fear_stage ¦ {a} was afraid to sing or talk in front of people. ¦ people, scared, sing ¦ {a} was not afraid to sing in front of people any more.
fear_road ¦ {a} was afraid of cars since a big crash. ¦ car, scared, slow ¦ {a} was not afraid to drive a car any more.
grief_water ¦ {a} did not go to the sea any more, because somebody was gone. ¦ sea, miss, boat ¦ {a} went to the sea again and thought of somebody who was gone.
grief_hills ¦ {a} did not walk up the hill any more, because somebody was gone. ¦ hill, miss, walk ¦ {a} walked up the hill again and thought of somebody who was gone.
grief_music ¦ {a} did not listen to music any more, because somebody was gone. ¦ music, miss, song ¦ {a} listened to music again and thought of somebody who was gone.
grief_table ¦ {a} did not cook the old food any more, because somebody was gone. ¦ cook, miss, taste ¦ {a} cooked the old food again and thought of somebody who was gone.
lost_child ¦ {a} missed somebody small who was gone. ¦ miss, love, gone
lost_love ¦ {a} missed the one {a} loved, who was gone. ¦ miss, love, gone
now_the_adult ¦ Everybody in the family asked {a} for help now. ¦ help, family, strong
let_down ¦ {a} did not trust people, because somebody had told a lie. ¦ trust, lie, truth
on_my_own ¦ {a} had learned to live alone. ¦ alone, quiet, strong
parents_split ¦ {a} lived in two homes and always had a bag ready. ¦ home, bag, door
burnt_hand ¦ {a} had lost a lot of money once and was careful now. ¦ money, careful, lost
phone_off ¦ {a} had worked too much once and wanted to rest now. ¦ rest, work, slow
not_needed ¦ {a} had lost a good job once. ¦ job, lost, work
came_through ¦ {a} had been very sad once and felt better now. ¦ better, talk, sad
one_day ¦ {a} wanted to be strong every single day. ¦ strong, day, proud
second_time ¦ {a} had been very sick once and was glad to be alive. ¦ alive, glad, sick
break_in ¦ {a} always looked at the door twice, because of a thief. ¦ door, lock, thief
unsaid_word ¦ {a} wanted to say sorry to somebody, but it was too late. ¦ sorry, late, call
new_parent ¦ {a} wanted to keep the children safe. ¦ safe, careful, love
held_by ¦ {a} felt safe and loved. ¦ safe, love, warm
small_again ¦ {a} loved to sit on the floor with a grandchild. ¦ floor, laugh, hug
somebody_noticed ¦ A good teacher had helped {a} once, and {a} wanted to help too. ¦ learn, help, good
not_alone ¦ {a} had somebody who always helped. ¦ together, help, laugh
sky_love ¦ {a} loved to look at the stars. ¦ star, sky, moon
table_love ¦ {a} loved to cook for everybody. ¦ cook, taste, smell
umbrella ¦ Somebody had been kind to {a} once, and {a} wanted to be kind too. ¦ kind, help, umbrella
carried ¦ Somebody had helped {a} in a bad time. ¦ help, thank, kind
water_love ¦ {a} loved the wind and the sea. ¦ sea, wind, boat
applause ¦ {a} loved it when people clapped. ¦ clap, loud, proud
far_away ¦ {a} had lived far away once. ¦ far, trip, city
said_it ¦ {a} had told everybody the truth and felt free. ¦ truth, free, brave
did_it ¦ {a} had a big dream once, and it came true. ¦ dream, true, proud`.trim().split('\n').map(row => {
  const [id, open, words, over] = row.split(' ¦ ');
  return [id, { open, words: words.split(', '), over: over || open }];
}));
/** One thing that stayed, as a sentence and its words. A fear that is over is told as such. */
const stayed = m => { const row = m && STAYS.get(m.id); return row && { s: m.over ? row.over : row.open, words: row.words }; };
const SKY = { rain: ['It was a rainy day.', 'rain'], snow: ['It was cold and there was snow.', 'snow'], clear: ['The sun was shining.', 'sun'], fog: ['There was fog, and nobody could see far.', 'fog'], cloudy: ['The sky was gray.', 'cloud'], storm: ['There was a big storm outside.', 'storm'], night: ['It was dark outside.', 'night'] };

const cap = s => s && s[0].toUpperCase() + s.slice(1), pick = (r, a) => a[(r() * a.length) | 0], esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const kindOf = w => w.age < 13 ? (w.male ? 'little boy' : 'little girl') : w.age < 18 ? (w.male ? 'boy' : 'girl') : w.age > 67 ? `old ${w.male ? 'man' : 'woman'}` : w.male ? 'man' : 'woman';
/** How somebody of this kind is, in one word that the model knows. */
const NATURE = t => !t ? [] : [t.extraversion > 0.68 && 'loud', t.extraversion < 0.32 && 'shy', t.agreeableness > 0.68 && 'kind', t.agreeableness < 0.3 && 'grumpy', t.openness > 0.68 && 'curious', t.conscientiousness > 0.7 && 'careful', t.conscientiousness < 0.3 && 'silly', t.neuroticism > 0.7 && 'nervous', t.neuroticism < 0.3 && 'brave'].filter(Boolean);

/** The words for how life has changed somebody: [trait, by at least, more of it, less of it]. */
const CHANGED = [['neuroticism', 0.05, 'nervous', 'brave'], ['agreeableness', 0.05, 'kind', 'grumpy'], ['extraversion', 0.05, 'loud', 'shy'], ['openness', 0.05, 'curious', ''], ['conscientiousness', 0.05, 'careful', ''], ['resilience', 0.05, 'strong', '']];
/** All the words that fit somebody: as they were born, but what life has made of them counts double and takes back the opposite. */
function natureOf(now, born) {
  let words = NATURE(now); if (!born) return words;
  for (const [trait, least, more, less] of CHANGED) {
    const by = now[trait] - born[trait]; if (!(Math.abs(by) >= least)) continue;
    const word = by > 0 ? more : less, other = by > 0 ? less : more;
    if (word) words = [...words.filter(w => w !== word && w !== other), word, word];
  }
  return words;
}
/**
 * d: { a, b (first names; b null: alone), whoA, whoB ({ age, male }), relation ('wife', 'mom', …), location, sceneId, pose, meal, weather, night,
 *      tone, news: [{ id, ago }], hobby, holiday, rng,
 *      traits, born (the same at birth), marks: [{ id, theme, over }], mark (id: what this scene looks back on) }: see selfOf in moment.js
 * → { open, lead(main, n), say(text) → in real names, tell(text) → in stand-ins, words, avoid, like }
 */
export function makeScript(d) {
  const r = d.rng, A = d.whoA, B = d.whoB, pa = A.male ? BOYS : GIRLS, a = pick(r, pa), b = d.b ? pick(r, (B.male ? BOYS : GIRLS).filter(x => x !== a)) : '', he = A.male ? 'He' : 'She', his = A.male ? 'his' : 'her';
  const fill = t => t.replaceAll('{a}', a).replaceAll('{b}', b || (A.male ? 'him' : 'her')), solo = t => d.b ? t : t.replace(/\bThey talked about/, he + ' thought about').replace(/^They were /, he + ' was ').replace(/\bThey\b/g, he).replace(/\bthey\b/g, he.toLowerCase()).replace(/ with each other| together/g, '');
  const sid = String(d.sceneId || ''), marks = d.marks || [], relived = stayed(marks.find(m => m.id === d.mark)), near = relived ? null : stayed(marks.find(m => m.theme && inTheme(m.theme, sid, d.location)));
  const act = relived ? { does: relived.s, words: relived.words } : ACT.find(x => x.re.test(sid)), pose = POSE.find(x => x[0].test(d.pose || '')), does = act ? act.does : pose ? pose[1] : ''; let does2 = near?.s || ''; const words = [...(act?.words || pose?.[2].split(', ') || ['day', 'home', 'happy'])];
  if (d.round) { const own = TALK.filter(t => t.from <= A.age && (!B || t.from <= B.age || B.age > 5)), mine = d.round % 3 === 1 && r() < 0.6 && stayed(pick(r, marks)), t = mine || own[(Math.floor(d.round * 7.3 + r() * 3)) % own.length]; if (d.round % 3) { does2 = t.s; words.splice(0, 3, ...t.words); } }
  const news = (d.news || []).map(n => ({ ...n, s: NEWS.find(x => x.re.test(n.id))?.s })).find(n => n.s), sky = d.weather && SKY[d.night && !/storm|rain|snow/.test(d.weather) ? 'night' : d.weather]; if (sky && r() < 0.35) words[2] = sky[1];
  if (d.meal && !does2) { const m = d.meal.toLowerCase().split(' ').pop(); if (/^[a-z]{3,9}$/.test(m)) words[0] = m; }
  const nature = pick(r, [...natureOf(d.traits, d.born), '', '']) || '', loves = d.hobby && HOBBY[d.hobby] && r() < 0.5 ? `${he} loved ${HOBBY[d.hobby]}.` : '', past = r() < 0.5 && !d.round && !near && !relived ? stayed(pick(r, marks))?.s || '' : '', kin = d.relation ? `${he} had ${/^(mom|dad|wife|husband|grandma|grandpa|boss)/.test(d.relation) || !/^[aeiou]/.test(d.relation) ? 'a' : 'an'} ${d.relation} named ${b}.` : d.b ? `${he} talked to a ${kindOf(B)} named ${b}.` : '';
  const heard = news ? (news.ago < 1 ? `That day, ${news.s}.` : news.ago < 30 ? `A few days ago, ${news.s}.` : `Not long ago, ${news.s}.`) : '', mood = d.tone < 0 ? `${a} felt very sad.` : d.tone > 0 ? `${a} was very happy.` : '', feast = d.holiday ? `It was ${d.holiday}.` : '', food = d.meal && d.b ? `They had ${d.meal}.` : d.meal ? `${he} had ${d.meal}.` : '';
  const scene = fill([`${d.b ? `${a} and ${b} were` : `${a} was alone`} ${placeOf(d.location)}.`, solo(does), food, heard, solo(does2)].filter(Boolean).join(' '));
  const open = fill([`Features: Dialogue\nWords: ${words.slice(0, 3).join(', ')}\nSummary: ${scene} ${d.b ? 'They talk about it.' : `${a} thinks about it.`}\nStory: \n\nOnce upon a time, there was a${/^[aeiou]/.test(nature || kindOf(A)) ? 'n' : ''} ${nature ? nature + (/^little|^old/.test(kindOf(A)) ? ' ' : ' ') : ''}${kindOf(A)} named ${a}.`, kin, loves, past, sky?.[0], feast, scene, mood].filter(Boolean).join(' '));
  const grown = A.age >= 16 && (!B || B.age >= 16), said = [], object = words[0];
  const talk = d.tone < 0 ? ['{x} said softly, "', '{x} looked at {y} and said, "', '{x} sighed and said, "', '{x} asked {y}, "'] : ['{x} said to {y}, "', '{x} smiled and said, "', '{x} asked {y}, "', '{x} looked at {y} and said, "', '{x} laughed and said, "'];
  const muse = [`{x} looked at the ${object} and thought, "`, '{x} thought, "', '{x} wondered, "', `{x} was quiet and thought, "`, sky ? `{x} looked at the ${sky[1] === 'fog' ? 'fog' : 'sky'} and thought, "` : '{x} thought, "', '{x} said to ' + (A.male ? 'himself' : 'herself') + ', "'];
  const NAMES = new Set([a, b]), real = t => t.replace(new RegExp(`\\b(${[a, b].filter(Boolean).join('|')})\\b`, 'g'), n => n === a ? d.a : d.b), tell = t => { for (const [x, y] of [[d.a, a], [d.b, b]]) if (x && y) t = t.replace(new RegExp(`(?<!\\p{L})${esc(x)}(?!\\p{L})`, 'gui'), y); return t; };
  return { a, b, open, words, grown, real, tell, said,
    lead: main => fill(pick(r, d.b ? talk : muse).replace('{x}', main ? '{a}' : '{b}').replace('{y}', main ? '{b}' : '{a}')),
    avoid: [...STRANGERS, ...[...BOYS, ...GIRLS].filter(n => !NAMES.has(n)), ...DARK, ...(grown ? NURSERY : [])],
    like: words.slice(0, 3) };
}
/** One or two whole sentences, or null. */
export function tidy(t) {
  t = String(t || '').replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} .,!?'’-]/gu, '').trim(); const s = t.match(/[^.!?]+[.!?]+/g) || (t.length > 3 ? [t + '…'] : []);
  let out = ''; for (const x of s.slice(0, 2)) if (!out || (out + x).length < 96) out += x; out = out.trim();
  return /\p{L}{2}/u.test(out) && out.length < 150 ? cap(out) : null;
}
const STOP = new Set('the a an i you we he she it to and of is are am was in on my your me do not that this so be can will have has for with let s t m re ll very'.split(' ')), content = t => new Set(t.toLowerCase().match(/[a-z]+/g)?.filter(w => !STOP.has(w)) || []);
/** How good a line is: near the subject, new, whole, and not talking to itself. Higher is better. */
export function judge(text, { words = [], said = [], self = '', other = '', sure = -1, ended = true }) {
  if (!text) return -99; const c = content(text), low = text.toLowerCase(); let s = sure * 0.9 + (ended ? 0.5 : -0.8);
  s += Math.min(2, words.filter(w => low.includes(w.replace(/e$|y$/, ''))).length) * 0.8; if (self && new RegExp(`\\b${self}\\b`).test(text)) s -= 2.5; if (other && new RegExp(`\\b${other}\\b`).test(text)) s += 0.15;
  for (const p of said) { const q = content(p); let n = 0; for (const w of c) if (q.has(w)) n++; const k = n / Math.max(2, Math.min(c.size, q.size)); s -= k > 0.6 ? 2.2 : k * 1.1; }
  const first = low.split(/[^a-z']/)[0]; for (const p of said.slice(-4)) if (p.toLowerCase().split(/[^a-z']/)[0] === first) s -= 0.45;
  const list = low.match(/[a-z']+/g) || []; if (list.length > 6 && new Set(list).size / list.length < 0.62) s -= 1.5; if (list.length < 3) s -= 0.7; if (list.length > 5) s += 0.3; if (/\byou are you\b|\bi am you\b|\bmy friend, my\b/.test(low)) s -= 2;
  const me = low.match(/\b(?:i am|i'm|i’m|as)(?: just| only| still)? an? (?:[a-z]+ ){0,3}?(woman|girl|lady|mommy|mom|mother|grandma|princess|queen|man|boy|daddy|dad|father|grandpa|prince|king)\b/)?.[1]; if (me && self && (/^(man|boy|dad|father|grandpa|prince$|king)/.test(me) ? !BOYS.includes(self) : !GIRLS.includes(self))) s -= 5;      // nobody is suddenly somebody else
  return s;
}
/** Writes the next line of a script. story: from story.js. → { text (in stand-in names), ended } or null */
export function writeLine(story, { prompt, words, avoid, like, said, self, other, rnd, tries = 3, sets }) {
  sets ||= { avoid: story.pieces(avoid || []), like: story.pieces(like || []) }; let best = null;
  for (let i = 0; i < tries; i++) { const l = story.say(prompt, { rnd, avoid: sets.avoid, like: said.length < 2 ? sets.like : null, temp: 0.72 + i * 0.1 }), text = tidy(l.text), s = judge(text, { words, said, self, other, sure: l.p, ended: l.ended }); if (text && (!best || s > best.s)) best = { text, s, ended: l.ended }; }
  return best;
}
