// quips.js — everything Dot and Gus say off the cuff. One line per quip; "a | b" is an exchange: one host starts, the other answers.
// Rules: {name} is the star, and the star is "they"; a line has to be true for every moment its pool can meet; under 90 letters a turn;
// nobody makes fun of death or illness. To add lines, just write them. scripts/check-recap.mjs reads them all.
export const pool = s => s.trim().split('\n').map(l => l.trim()).filter(Boolean).map(l => l.split(' | '));

export const FRAME = {
  open: pool(`
    Good evening. A lot has happened to {name}. | I took notes. I lost them.
    Welcome back. You missed a few things. | {name} did not notice you were gone.
    Here is {name}, as you left them. | Roughly.
    We never stopped filming. | We are not allowed to.
    There you are. We kept your seat. | I sat in it. It is warm.
    You have been away. | We have not. We live here.
    Let us catch you up on {name}. | Slowly. I am still catching up myself.
    Good evening from the desk. | It is a new desk. It looks like the old desk.
    Previously, on {name}. | I love it when you say that.
    So. What did you miss? | Do not tell them everything at once.
    We watched so that you did not have to. | We would have watched anyway.
    It has been busy here. | It has been Tuesday here.
    Sit down. We have pictures. | Moving ones.
    Hello again. {name} is fine, before you ask. | Mostly fine. Roll the tape.
    I am Dot. | I am Gus. We rehearsed that.
    We cut it down to the good parts. | I wanted to keep all of it.
    Good evening, and welcome to the short version. | The long version is a life.
    You look rested. | You cannot see them, Dot.
    A few things happened while you were out. | One of them was my fault. Not on tape.
    Let us go back a little. | Not too far. My knee.
    Did you bring snacks? | They never bring snacks.
    We have been saving these for you. | In a box. With your name on it.
    Four hundred cameras, and we picked these. | I picked one. It was my turn.
    Tonight: {name}. | Every night: {name}.
    Welcome to the desk. | Please do not touch the desk.
    We counted the hours. | I counted the biscuits.
    Hello. Yes, still us. | The contract is very long.
    This is what the viewers wrote in about. | One viewer. Many letters.
    You came back. | I had a bet on that. Thank you.
    The tape is ready. | The tape was ready an hour ago. I was not.`),
  whole: pool(`
    A whole life in two minutes. | I have seen it three times.
    Let us start at the very beginning. | It was a small beginning.
    This is the big one. | I brought two handkerchiefs.
    From the first cry to today. | I was there for both.
    They asked for all of it. | All of it? | Then we had better sit down.
    Everything we know about {name}. | Which is everything.
    One star. One life. No second takes. | We asked. There are no second takes.
    I have been on this show since day one. | You had more hair on day one.
    Lights, please. This is {name}. | Lower. It is a long story.
    Where do we even begin? | At the birth, Gus. It says so here.
    The archive has eleven kilometres of shelves. | We brought the best metre.
    If you know {name}, you will like this. | If you do not, you will by the end.
    We have never told it in one go. | We have never been asked.
    Get comfortable. It is a whole person. | They take a while.
    I laughed. I cried. I ran out of tape. | We found more tape.
    A story with everything in it. | Except a script.`),
  close: pool(`
    And now, live. | Do not touch the dial.
    That is all we have. The rest is happening now. | Back to {name}.
    More when there is more. | There is always more.
    You are up to date. | It will not last.
    And here we are. Now. | I like now. It is my favourite.
    That is the past dealt with. | Until tomorrow, when there is more of it.
    Over to the cameras. | They never left.
    Thank you for watching. | Thank you for coming back.
    That is it from the desk. | I am staying at the desk. I live near it.
    {name} is on in three, two… | You always stop at two.
    Good night from me. | And good night from the lamp.
    What happens next? | Nobody knows. That is the whole idea.
    We will be here. | We are always here. Send soup.
    Now you know what we know. | Which is not much. But it is on tape.
    Back to the real thing. | With real weather. We think.
    Mind the step on the way back. | There is no step. | There was.
    Go on, they are waiting. | They do not know that they are waiting.
    And cut to live. | I love that button.
    That is your lot. | It was a good lot.
    Same time tomorrow? | We do not have anywhere else to be.
    The rest has not happened yet. | I checked.
    Enough from us. | I had one more. | Tomorrow, Gus.
    See for yourself. | The kettle is on over here.
    Off you go. Say hello from us. | They cannot hear us. | Say it anyway.`),
  over: pool(`
    And that was the life of {name}. | Thank you for watching.
    That was {name}. All of it. | I would watch it again from the start.
    We have no more tape. | We have all of it. That is different.
    The cameras are off now. | I left one on. Just the small one.
    Good night, {name}. | Good night.
    What a run. | Never missed a day.
    There will not be another one like it. | No. There will not.
    Somebody should say something. | You just did, Dot.
    We were lucky to have the seats. | The best seats in the house.
    I do not know what to do with my evenings now. | Start again at episode one.`),
};

/** By mood of the event: 2 the great days … -2 the worst ones, `plain` a moment out of an ordinary day, `grave` for what nobody should joke about. */
export const MOOD = {
  2: pool(`
    I am not crying. It is the lamp.
    I wore my good tie for this.
    We played it twice in the control room.
    I have been waiting years for that one.
    You can hear a cameraman clapping.
    The whole crew had cake.
    I stood up. At the desk. Alone.
    Somebody frame that.
    That is going in the opening titles.
    I rang my mother about it.
    We had to stop the tape. I needed a minute.
    If you watch only one thing this year, watch that.
    Did you see their face? | I have seen it forty times.
    That one goes on the wall. | The wall is full. | Then we need a wall.
    I told you so. | You did not. | I thought it very loudly.
    Best day so far? | Ask me again in ten years.
    Even the sound man smiled. | He never smiles. | He smiled.
    I hugged a stranger in the corridor. | That was me.
    I had something in my eye. | Both eyes? | It was a big something.
    Now that is television. | That is life, Gus. | That too.
    We broke a glass in the control room. | On purpose. It felt right.
    I would like to thank camera nine.
    They earned that. Every bit of it.
    Nobody blinked. I checked the tape.
    I still have the confetti in my shoes.
    We rang the bell. We have a bell for that.
    How do you follow that? | You do not. You have lunch.
    You cannot write that. | We tried. It was worse.
    Look at them go. | I am looking. I cannot see. | Tissue?
    There goes my voice. | Finally. | I heard that.
    I want that day on a mug.
    One for the grandchildren. Anybody's grandchildren.
    I had goosebumps. In a cardigan.
    That got a standing ovation in the canteen.
    I forgot to breathe there. | I noticed. You went blue.
    Rewind it. | We have a schedule. | Rewind it, Gus.
    The night shift is still talking about it.
    We all took the long way home that evening.
    I have run out of nice words. | Take one of mine. "Lovely." | Lovely.
    Some days pay for all the others.`),
  1: pool(`
    Good for {name}.
    I like it when they smile.
    Nobody told us. We had one camera on it.
    That went better than rehearsed.
    It is the small things.
    My sister sent me a clip of that.
    I would watch it again.
    Well, that is nice.
    A good day. I put a little star next to it.
    I gave it eight out of ten. | Out of ten? | I am saving the ten.
    See? It works out sometimes.
    I made a note. The note says "nice".
    There is a spring in that step.
    We used the warm filter. We did not need to.
    Good things come in small episodes.
    That made my week. | It was Monday. | It was a strong start.
    I would have been nervous. | You are nervous now. | It is a big desk.
    Not bad at all. | High praise from you.
    I clapped. Quietly. With one hand.
    {name} looked pleased. I was pleased. We were all pleased.
    That is how you do it. | Have you ever done it? | No. But that is how.
    A win is a win.
    The canteen put on the good biscuits for that.
    You could see it coming. | I could not. | I put it in the notes, Gus.
    I have watched worse on other channels.
    Somebody up there likes {name}. | That is the lighting man.
    That deserved better music.
    Do you remember doing that? | I remember watching it.
    Onwards. | Upwards. | Let us not get carried away.
    It suits them.
    I had my doubts. I keep them in a drawer now.
    Good episode, that. Underrated.
    They slept well that night. We have the footage.
    The critics liked it. I am the critics.
    Quite right too.
    One more for the good pile.
    I smiled so hard that my earpiece fell out.
    Look, no cue cards. | They never have cue cards. | And yet.
    Write that one down. | I did. In pen.
    That is going in the Christmas letter.`),
  0: pool(`
    And that was that.
    It is not in the script.
    You had to be there.
    I have no questions.
    Make of that what you like.
    Well. That is a thing that happened.
    I would like to see the paperwork.
    Nobody warned the desk.
    Is that normal? | It is on television. So, yes.
    I turned to a new page for that.
    Hm. | What does that mean? | It means "hm".
    I have thought about it, and I have no opinion.
    We had a meeting about it. It was a short meeting.
    Could be good. Could be bad. Let us call it Thursday.
    I looked it up. It did not help.
    The jury is still out. | There is a jury? | There is always a jury.
    That is one way to spend a day.
    I filed it under "other".
    Interesting. | You say that about everything. | I find it interesting that you say so.
    It is always something.
    Life, eh? | Do not just say "life, eh". | It covers a lot.
    I did not see that coming. I was looking the other way.
    We argued about what it means. | It means it happened.
    Turn the page.
    My uncle had one of those. | One of what? | Days.
    I am going to need a bigger notebook.
    Plot, at last. | It is not a plot. | It is plot-shaped.
    Nobody clapped. Nobody left, either.
    I wrote a question mark. Then I underlined it.
    There were letters about that. | Good ones? | Long ones.`),
  '-1': pool(`
    Oh, {name}.
    It happens to all of us.
    We nearly looked away.
    I did not enjoy that week.
    It passed. It took a while.
    They kept the lights low that day.
    I wanted to pass them a blanket through the screen.
    Chin up, {name}. We are on your side.
    Tomorrow has no mistakes in it yet.
    I sent a card. We are not supposed to send cards.
    We do not get to help. That is the hard part of the job.
    Some episodes you just sit through.
    I would skip that one. {name} could not.
    I made tea. Nobody drank it.
    Not their best day. | Not mine either, that one.
    It gets better. | You have seen the next tape? | I just know.
    That was unkind of life.
    I shouted at the monitor. | Did it help? | A little.
    Somebody give that person a biscuit.
    We changed the music. It felt rude.
    I have had that day. Different shoes, same day.
    Ouch. | Is that your official comment? | Ouch, officially.
    You never film the day that it stops hurting. It just does.
    I wanted to press stop. There is no stop.
    They got up the next morning. That is the part I liked.
    A long day. You could tell by the shoulders.
    The control room was very quiet.
    Remember, they do not know that we are rooting for them.
    That went in the book. In pencil.
    Deep breath, {name}. | Deep breath, Gus. | Yes. Thank you.
    It is all right. | Is it? | It will be.
    I have never liked that camera since.`),
  '-2': pool(`
    We left the camera running. Nobody spoke.
    I still think about it.
    There is no good angle for that.
    We stayed with {name} all night.
    Give us a moment.
    We thought about cutting that. {name} did not get to cut it.
    The whole crew stayed late. Nobody asked them to.
    I took my earpiece out for that one.
    No jokes from the desk about that.
    You just want to reach in. | You cannot reach in. | I know.
    We went on air the next day. I do not know how. Neither did {name}.
    That was a hard one to watch. It was harder to live.
    I wrote nothing down that day.
    We turned the studio lights off for a while.
    They kept going. I want that on the record.
    Are you all right, Dot? | Keep the tape running.
    Everything after that is a little different. You can see it.
    Some days the job is only to stay.
    I have no line for that. | Then we do not need one.
    That is the day I stopped calling it a show.
    We did not zoom in.
    Even the weather machine went quiet.
    I went home and rang everybody I know.
    It was dark for a while. Then somebody opened a curtain.`),
  grave: pool(`
    Give us a moment.
    We left the camera running. Nobody spoke.
    No jokes from the desk about that.
    We turned the studio lights off for a while.
    I took my earpiece out for that one.
    I have no line for that. | Then we do not need one.
    We did not zoom in.
    Some days the job is only to stay.
    I still think about it. | So do I.
    We are so sorry, {name}.`),
  plain: pool(`
    An ordinary day. My favourite kind.
    Nothing happened. Beautifully.
    Four cameras on that. Worth it.
    This is the part people skip. Do not skip it.
    I could watch this for hours. I have.
    No plot. No problem.
    We sent a crew of nine for that. | And? | Lovely crew.
    You will not find that on the other channels. | There is a reason. | Shame.
    That is what most of it looks like. I like most of it.
    I asked for drama. They sent this. I kept it.
    Quietly, one of my top ten.
    Is that it? | That is it. | Wonderful.
    Ratings were low. Mood was high.
    I had my lunch to that.
    The director wrote "more of this" on the wall.
    I once watched this scene with the sound off. Still good.
    What is it about? | It is about ten minutes.
    No notes.
    Someone in the audience sighed. In a good way.
    I put my feet up for that.
    You know what that is? A life. That is what it is made of.
    Nothing to report. I am reporting it anyway.
    It went on for a while. I did not mind.
    We nearly cut that. I hid the scissors.
    Blink and you miss it. | I blinked. | We have it on tape.
    There should be a prize for days like that.
    Camera six fell in love with the light there.
    Not every day needs a headline.
    I like how {name} does nothing. It is a talent.
    I would pay to have that afternoon.
    This one is for the real fans. | Hello, both of you.
    Filmed in one take. Like everything here.
    My favourite part is the middle.
    Did anything happen? | Something always happens. | Such as? | That.
    If you listen closely, you can hear almost nothing.
    Peak television. I will not be taking questions.
    Slow, steady, and a bit crumpled. Like Gus. | I heard that.
    I have a cushion with that scene on it.
    I read the script. It was blank. They nailed it.
    Somewhere there is a viewer who has waited all week for that. | Hello.`),
};

/** Remarks inside the biography; about any life for which the part is true. */
export const BIO = {
  birth: pool(`
    Two of the cameras cried as well.
    We had been testing the lights for nine months.
    {name} looked straight into camera four.
    Take one. It went perfectly.
    No rehearsal. Straight on air.
    The first review came from next door. It said "loud".
    I spilled my coffee on the first page of the log. It is still there.
    Everybody in the control room was suddenly somebody's uncle.
    The weather was arranged. The rest was not.
    That was a good entrance. A lot of entrance for that size.
    We drew lots for who could say "action". Nobody could say it.
    Six pounds of star. Give or take a star.
    The show had a name, a set and a crew. Then it had a person.
    We cheered so loudly that somebody woke up. It was {name}.`),
  only: pool(`
    No brothers, no sisters. {name} had all the toys.
    An only child. The back seat was never crowded.
    No brothers or sisters. Nobody to blame for the vase.
    An only child. Every drawing went on the fridge.
    No brothers, no sisters. Hide and seek took for ever.
    An only child. The last biscuit was never in dispute.
    No brothers or sisters. We offered an understudy. They said no.
    An only child, with the whole crew for company.
    No brothers, no sisters. The top bunk was free all year.`),
  onlySoFar: pool(`
    No brothers or sisters so far. {name} has all the toys.
    No brothers or sisters so far. The back seat is all theirs.
    An only child, for now. We keep a spare cot in the props room.
    No brothers or sisters so far. Every biscuit is accounted for.
    An only child, at the moment. The audience is hopeful.`),
  stayed: pool(`
    And stayed with it.
    We are still learning what it involves.
    One job since. I respect that.
    Never changed the chair.
    Still the same mug.
    No change of direction. The set designers were grateful.`),
  children: pool(`
    Nobody slept, including us.
    We had to order more cameras.
    The laundry got its own episode.
    There was a crayon on the lens for years.
    We lowered half the cameras to knee height.
    The noise department asked for a raise.
    Breakfast has been a crowd scene ever since.
    Somebody drew on the set. We kept the wall.
    I knitted something. It was meant to be a hat.
    We ran out of birthday cake footage. No, we did not. Nobody could.`),
  keep: pool(`
    We kept this picture. Everybody is still in it.
    That picture hangs in our corridor now.
    We went back to the tape for this one. It took us a while to press play.
    Everybody held still for a moment. I am glad that they did.
    I look at that one on my way in. Every morning.
    They laughed right after this was taken. You cannot see it. I know it.
    The best picture we have. It was going to be a test shot.
    We will keep the seat.
    That one stays up. I do not care who redecorates.
    I would give a lot of tape for one more of those.`),
  keepPet: pool(`
    The best actor we ever had. Never missed a mark.
    Sat still for the photograph. The only time ever.
    There was a treat behind the camera. It was the only way.
    A very good animal. Put it in the credits.
    Not one line in the whole series. Did not need one.
    We still find hair on the tripod. We leave it there.`),
};

/** What fits the moment itself. The first word is what has to match: event id, scene id or location. `min`: the mood has to be at least that. */
const ABOUT = [
  [/^heirloom_(given|found|mended|passed)/, 1, `
    Somebody held that long before there was a show.
    It has outlived four camera teams.
    We have it on tape since the very first day. In the background. | Nobody noticed? | I noticed.
    You do not own a thing like that. You look after it.
    It still smells of the old house. | How would you know? | I asked the sound man.
    Not worth a penny. Not for sale either.`],
  [/^heirloom_(lost|gone)/, -1, `
    It is always the thing nobody can buy again.
    We know where it is. We are not allowed to say.
    I looked too. Behind our own desk, even.
    A small thing, and the whole house is quiet.
    Have they tried the coat? | They have tried the coat. | The other coat.
    Things come back. Not all of them. But things do come back.
    Somewhere there is a drawer that knows.`],
  [/^(helped_through|favour_returned|made_up|money_back)/, 1, `
    Soup. It is nearly always soup.
    No big words. Two cups and a chair.
    I have waited for that door to open since spring.
    Somebody had to go first. It is always the longest walk.
    That is what I call a good episode. Nothing exploded.
    They laughed about it. Not at once. But they laughed.`],
  [/^(money_gone|not_at_funeral|empty_chair)/, -1, `
    Nobody said anything. That was the loud part.
    We had a camera on the empty chair all evening.
    That one will take years.
    I know that silence. I grew up in it.
    It was not about that. It is never about that.
    Some things you can only say badly.
    I would have called. | Would you? | I would have meant to.`],
  [/^(face|back)_/, 1, `
    I have watched this being avoided for years.
    Nobody clapped. We did, in here.
    One step. I spilled my coffee.
    The bravest thing this week, and it took four minutes.
    I told you. | You told me never. | I told you one day.`],
  [/^adoption/, 1, `
    So many forms. And then somebody holds your hand.
    Hello, you. We kept you a hook.
    One small suitcase. It took all day to unpack.
    They asked three times if this was the right house. It was.
    Nobody is born into this show on page one. Some come in later, and steal it.
    We had the coat hook ready for a year. | You checked it every day. | Twice.
    The door stayed open a little that night. Everybody slept better.
    I had a speech. Then I saw the shoes by the door.`],
  [/^birth$|birth_delivery|newborn|sibling_born|first_child|subsequent_child|grandchild_born|niece_nephew|child_delivery/, 1, `
    Hello, you. | It cannot talk yet, Gus. | I can wait.
    Ten fingers. Ten toes. I counted along.
    New cast member. No lines yet. Great presence.
    The smallest contract that we ever signed.
    Nobody slept that week. Including the camera.
    Who does it look like? | A potato. | Gus. | A lovely potato.
    The hospital has very good light. I have always said so.
    That is the loudest entrance we ever filmed.
    Everyone whispered. Except one.
    They all count the toes. Every time. Nobody has ever found eleven.`],
  [/child_wedding|sibling_wedding|wedding_guest/, 1, `
    There was dancing. There was an uncle. There is always an uncle.
    I cry at weddings. I cry at this desk. I am consistent.
    Who made the speech? | Everyone. | Oh no.
    Front row, best suit, no handkerchief. Rookie mistake.
    I like a wedding where somebody else pays.
    The shoes came off at ten. I timed it.
    The cake had more floors than my house.`],
  [/^marry$|^engagement$|^proposal$|honeymoon|(silver|golden)_wedding|wedding_reception|anniversary/, 1, `
    I knew it when they shared that umbrella. | You say that about everybody.
    I threw rice at the monitor.
    The band knew four songs. They played them well.
    That is love. | How can you tell? | They let go of the remote.
    The crew signed the card. All two hundred of us.
    I have the napkin. I am not supposed to have the napkin.
    Two toothbrushes, one cup. That is the whole story.
    Did somebody catch that? | Camera three caught everything.
    They still look at each other like that. I checked.
    I had a speech ready. Nobody asked. I have it here.`],
  [/first_kiss|meet_partner|first_crush|workplace_romance|blind_date|restaurant_date|_date$|prom$|school_dance/, 0, `
    We looked at the ceiling. It was only polite.
    Oh, I know that face. | What face? | That one.
    They talked about soup for an hour. That is how it starts.
    Somebody in the control room said "finally".
    I held my breath. Then I held Gus's arm. | It is still sore.
    Sweaty hands. You cannot see it. I can tell.
    Nobody knows where to put their arms. Nobody ever has.
    Romance. | At this hour? | It keeps its own hours.
    Did you see them not look at each other?
    They laughed at the same time. I wrote down the time.
    I rang my wife. | You are not married. | I rang somebody's wife.`],
  [/breakup|divorce|first_heartbreak|proposal_rejected|parting_/, -2, `
    We filmed the door for a while. It seemed right.
    I liked them together. | I know. | I really did.
    Half of the bookshelf went. You notice the gaps.
    There is no villain in that one. That makes it harder.
    Somebody has to keep the kettle. Nobody wants the kettle.
    They will be all right. Both of them. Not today.
    That song was on the radio again. Of course it was.
    I took nobody's side. I had a side. I kept it to myself.`],
  [/graduat|scholarship|first_day_school|kindergarten|school_|_school|spelling_bee|science_fair|exam|college_enroll|favourite_teacher|school\/|university\//, 0, `
    I still have dreams about that corridor.
    The bag was bigger than the ambition. Only just.
    I was top of my class. | It was a class of one. | Top.
    Somebody drew on the desk. We know who. We will never tell.
    You can smell the chalk from here.
    Sit up straight. | Me? | Everybody.
    I never learned to divide. Look at me now. | Yes.
    The back row has all the best stories.
    There is always one shoe in the wrong bag.
    Raise your hand if you know the answer. | What was the question?
    The clock in that room is slower than other clocks. We measured it.
    That is the face of somebody who did the reading. Or did not.
    A whole room full of people waiting for a bell.
    Education. | Expensive? | Itchy.`],
  [/first_steps|first_word|lost_tooth|learn_bike|child_first|child_learns|first_haircut|toddler|baby_|stroller|home\/nursery|daycare/, 0, `
    Straight into the coffee table. A classic.
    Tiny shoes. I cannot cope with tiny shoes.
    They grow up so fast. | It has been a week. | So fast.
    The floor and I were both ready.
    Somebody call the grandparents. | They are already on the phone.
    That sock lasted four minutes. A record.
    I did that at that age too. | Everybody did, Gus. | I did it well.
    We lowered camera two for that. It is at knee height now.
    There is jam on the lens. We left it on.
    Big day for somebody that small.
    A nap was had. By me.
    No fear at all. | No sense either. | It goes together.`],
  [/birthday/, 0, `
    One breath for all the candles. Almost.
    They made a wish. We have it on tape. We are not telling.
    Another year. It suits them.
    I ate the corner piece. From the studio cake. It is complicated.
    The balloon outlived the party by nine days.
    Who chose that paper hat? | It chose them.
    Everybody sang. Nobody agreed on the key.
    How old? | It is on the screen, Gus. | I was being polite.`],
  [/pet_|adopt_pet|\bvet\b|_pet$|_dog|dog_|_cat_|kitten|puppy/, 0, `
    The real star of the show, if you ask the letters.
    Gets more fan mail than both of us.
    Does its own stunts.
    Never looks into the camera. A professional.
    Who is a good actor? | I am. | I meant the pet.
    I asked for one for the studio. They gave me a plant.
    That one knows where the cameras are. I am sure of it.
    It has an agent. I have met the agent. Also a pet.
    Hair on every sofa in the building.
    We tried to give it a line once. It refused.`],
  [/kitchen|cook|bake|bakery|breakfast|dinner|lunch|supper|soup|restaurant|cafe|brunch|market|food/, 0, `
    I could smell that from here. | That is the canteen. | Oh no.
    Needs salt. | You cannot taste it. | It always needs salt.
    I got hungry. We had to stop the tape.
    I wrote down the recipe. It says "some".
    One more bite. | That is what they all say. | And they are right.
    Crumbs on camera four again.
    The secret is butter. It is always butter.
    My grandmother would have had something to say about that pan.
    I have never seen anybody that happy about a potato.
    Nobody ever films the washing up. We do. It is upstairs.
    That is a very full plate. I respect it.
    I asked for the leftovers. | They are from years ago. | I asked.
    You can tell a lot about a person by how they cut bread.
    The fork is on the wrong side. | Nobody is looking. | Everybody is looking.
    Somebody burned something. It was not on the menu.
    I rate it four spoons. | Out of? | Spoons.`],
  [/beach|\bsea_|_sea$|pool|swim|^river|_river$|lake|boat|harbour|pier|cruise|hot_spring|aquarium|lighthouse/, 0, `
    Sand in everything. We are still finding it.
    The sound man fell in. He is fine. The sound is not.
    I cannot swim. | You are at a desk. | I know. It is a relief.
    We put a camera in the water. It has moved on. We wish it well.
    Look at that blue. We did not even paint it. I think.
    Big sky. Small people. I like that shot.
    A gull took the clapperboard.
    I could hear the water in my earpiece. Or it is broken.
    Somebody got wet who did not plan to. It was the director.
    That is how I imagine my holidays. | You never take holidays. | I imagine them.`],
  [/mountain|ski_|summit|snow|ice_rink|climb|hike|forest|campsite|camping|countryside|desert/, 0, `
    I got tired just watching.
    We carried the camera up there. The camera did not say thank you.
    Fresh air. | How is it? | From here? Convincing.
    Nobody fell. | I had money on that. | Gus.
    The view is real. We asked twice.
    Wear a hat, {name}. | They cannot hear you. | My mother taught me to say it.
    That tree has been in three episodes. It has an ego now.
    Nature. | It is very big. | It is mostly outside.
    My legs hurt in sympathy.
    Somebody forgot the sandwiches. It is always the same somebody.`],
  [/vacation|abroad|airport|airplane|hotel|road_trip|train_station|travel|suitcase|cruise/, 0, `
    We packed the whole studio for that. Twice.
    Wish I was there. | We were there, Gus. | I was carrying a tripod.
    The suitcase did not close. Then it did. Then it did not.
    I got a postcard. From camera seven.
    Where is that? | Far. | How far? | Two forms and a stamp.
    They looked at the map upside down for an hour. Nobody said anything.
    Everybody is taller on holiday.
    That was the good weather. We had it flown in.
    Someone packed eleven socks. I will not say who.
    They came back with a hat. They always come back with a hat.`],
  [/sports|marathon|stadium|\bgym|bowling|dance_studio|trophy|exercise|bike_path|yoga/, 0, `
    I pulled something. Watching.
    And the crowd goes mild.
    Good form. | You know about form? | I have filled in many.
    That is going to hurt tomorrow. It hurt. We have tomorrow on tape.
    I used to be an athlete. | When? | Briefly.
    Sweat on the lens. We wiped it. Respectfully.
    It is about taking part. | Who won? | I am not saying. I am just asking.
    Knees up, {name}. Not that high. There we go.
    One, two, and I need to sit down.
    I shouted instructions at the screen. None of them helped.`],
  [/first_job|new_job|promotion|job_interview|^office|^work_|remote_work|keynote|big_project|internship|conference|factory|warehouse|call_center|newsroom|job_site|retire|business/, 0, `
    That chair squeaks. We have a whole reel of it.
    What do they do all day? | Emails, mostly. | It looks heroic.
    I have had this job for ever. I still do not know who my boss is.
    Somebody ate somebody's yoghurt. The investigation continues.
    That could have been a letter.
    They nodded for an hour. Excellent nodding.
    I like the part where they go home.
    Nice handshake. Dry. Firm. I would have hired them.
    There is a plant in that office older than me.
    Look busy. | I am busy. | It is a show, Gus. Look it.
    Paid by the hour. Filmed by the minute.
    The coffee there is famous. Not for a good reason.
    I timed that meeting. It is still going, in a way.
    First in, last to find the exit.`],
  [/friend|sleepover|treehouse|home_alone|party|housewarming|reunion|neighbour|bar$|nightclub|karaoke/, 0, `
    You need one person who laughs at your jokes. | I have you. | I do not laugh.
    They talked until the lamp gave up.
    I was not invited. We had forty cameras there and I was not invited.
    Everybody left at the same time. It took an hour.
    Old jokes. The best kind. You know where to laugh.
    Would you help me move house? | I would send a card. | That is friendship.
    That is a good group. I would like to be a chair in that room.
    Nobody can remember what was so funny. It was very funny.
    Two people and a bench. You could make a whole series of it. | We did.
    Somebody told the story again. It has grown.
    I lent them a joke once. They never gave it back.`],
  [/grandparent|grandchild|family|sibling|mother|father|parents_/, 0, `
    Every family has one loud one. | Who is it in yours? | WHO SAID THAT?
    The biscuit tin came out. You know that it is serious.
    I know all their birthdays. I forget my own.
    "You have grown." It is the law. Somebody has to say it.
    They all talk at once, and they all understand. It is a miracle.
    Same nose. Three generations of the same nose.
    I like it when the whole cast is in one room.
    Nobody won that argument. It started in spring.
    Somebody is always looking for their glasses. They are on the head.
    Leave early, they said. That was the third goodbye.`],
  [/concert|music|instrument|festival|^sing|_sing|karaoke|dance|guitar|piano|record_release|venue/, 0, `
    I hummed it for a week. The crew asked me to stop.
    That was almost the right note. | It was next door to it.
    I tapped my foot. Union rules allow one foot.
    Louder! | Please, not louder.
    The neighbours sent a letter. It was mostly nice.
    I played the triangle once. | Professionally? | Once.
    Nobody can dance to that. Everybody did.
    Our sound man cried. He says it was the bass.
    You can hear the joy. It is slightly flat.
    I have that on cassette. I do not have anything that plays cassettes.`],
  [/museum|theatre|cinema|^art_|paint|pottery|library|book|poem|write|memoir|studio$|observatory|gallery|hobby/, 0, `
    I stood in front of it for an hour. It was the fire exit.
    Very moving. | You fell asleep. | It moved me to sleep.
    There is paint on the camera. We left it. It is art now.
    Is it finished? | Never ask that. Never ever ask that.
    I do not know much about art. I know when to nod.
    Culture. You can tell by how quietly people cough.
    Shh. | I did not say anything. | You were about to.
    I bought the postcard. It is of the shop.
    What is it meant to be? | A bowl. | A brave bowl.
    I read that one. | All of it? | The back.`],
  [/first_apartment|buy_home|move_|moving|sell_home|home_renovation|fix_|garage|workshop|hammer|shelf|lamp|bulb/, 0, `
    Left a bit. Up a bit. It has been crooked ever since.
    There was one screw left over. We still do not know.
    The smallest key opens the biggest door. | Is that a saying? | It is now.
    We had to hide all the cameras again. Two weeks in a crawl space.
    Boxes marked "misc". So many boxes marked "misc".
    I would have called somebody. | Whom? | Anybody.
    It is not much. It is theirs. It has a cupboard.
    Measured once. Cut three times.
    The sofa went in through the window. We do not talk about the window.
    You turn it clockwise. | The other clockwise.`],
  [/garden|yard|allotment|\bpark|farm|picnic|bench|^tree|_tree|flower|balcony|rooftop|bird|zoo/, 0, `
    There is a bee in this episode. It got a credit.
    Something grew. Nobody knows what. We are all proud.
    That duck has been following the crew for days.
    I planted a tomato once. It moved out.
    Sit on a bench long enough and a story comes by. That is the whole job.
    The pigeons are not ours. We have asked them to leave.
    I like green. | It is a good colour. | That was my whole point.
    Look, a squirrel. | Where? | Years ago, Gus. It is a tape.
    Grass on the knees. The mark of a good afternoon.
    A leaf fell on cue. We could not have paid for that.`],
  [/^rain|_rain|storm|umbrella|puddle|^walk_in_rain/, -1, `
    We have a man for the rain. He got carried away.
    I got wet just looking.
    One umbrella, and nobody holding it right.
    That is not in the forecast. I read the forecast. I wrote the forecast.
    It only rained on the one street. We are looking into that.
    The sky was in a mood.
    Wet socks. I can feel them from here.`],
  [/^car$|^car_|_car$|^driv|^bus_|_bus$|bus_stop|^train_|_train$|taxi|bike_bells|bike_run|mechanic|gas_station|commute/, 0, `
    Mirror, signal, hope.
    Every light was red. We did not do that. This time.
    I like a window seat. You can pretend that you are in a film.
    Are we there yet? | Nearly. | You said that at the last tree.
    They took the long way round. The long way has better trees.
    I would have turned left. | You always turn left. | It is always left.
    Somebody waved. Nobody knows who. Everybody waved back.
    That engine makes a sound like my uncle.
    The bus was late. The bus is always late. We own the bus.
    Parked it in one go. | In one? | We edited.`],
  [/supermarket|^store|^shop|_shop|laundr|post_office|^bank|barber|salon|^hair|haircut|errand|market|dentist|teeth/, 0, `
    They went in for milk. They came out with a lamp. No milk.
    I have never picked the fast queue. Not once.
    Mundane? | Majestic.
    That trolley has a bad wheel. It has always had a bad wheel.
    One sock went in and never came out. The search goes on.
    Just a trim, they said. | They always say that.
    The list was on the kitchen table. I could see it. I could not say anything.
    Somebody found the good apples. At the back. That is where they hide.
    Exact change. | Show-off.
    I have the receipt. | Why? | It is an archive, Gus.`],
  [/sofa|living_room|tv_|board_game|chess|cards|^tea_|_tea$|_nap$|^nap|^read_|^reading_side|_read$|blanket|knit|puzzle|jigsaw|balcony|hallway|phone_scroll|bath/, 0, `
    I want that blanket.
    That sofa has seen more of life than I have.
    There is a dent in that cushion the shape of a decade.
    They were watching television. We were watching them. Who is watching us? | Do not.
    A good sit. One of the great sits.
    Tea fixes nothing. It just makes it warmer. That is enough.
    One piece is missing from that puzzle. It is in my pocket. I will not say how.
    Whose turn is it? | Nobody ever knows. That is the game.
    Do you ever just sit like that? | It is my whole job.
    That lamp is on every night. I have grown fond of that lamp.
    I could move in there. | You could not. | The hallway, then.
    If you look at the window, you can see the boom. | You cannot. | Do not look.`],
  [/^care_/, 0, `
    The chair by the window is taken. It has been taken since spring.
    Those two cheat at cards. Both of them. It balances out.
    Best gossip in the whole series comes from that corridor.
    That is where I want to go. They have pudding twice.
    There are nine hundred years of stories in that room.
    She has told it before. It was better this time.
    Dancing with proper heels. I will not hear a word against it.
    Tea at three. You could set the moon by it.`],
  [/illness_recovery|remission|health_recovery|addiction_recovery|feeling_better/, 0, `
    Back on their feet. I stood up too.
    That was the first good breakfast in a while. We filmed all of it.
    The nurse waved us goodbye. She knew where the camera was.
    I have never been so glad to see anybody be bored.
    Open the window. That is better.
    We had a calendar on the wall. We crossed off every day.`],
  [/illness_acute|chickenpox|food_poisoning|child_sick|sick|wisdom_teeth|braces|injury_minor|broken_bone|kidney_stone/, -1, `
    Get well soon, {name}. | They got well. It is a tape. | Good.
    Soup. Blanket. Repeat.
    I felt my own forehead. Just to be sure.
    Everybody has advice when you are ill. Nobody has soup.
    A day in bed looks better from outside the bed.
    I brought grapes to the studio. We ate the grapes.
    The thermometer had its own close-up.
    That is a brave face. I know a brave face.`],
  [/bad_haircut|locked_out|lost_wallet|reply_all|neighbour_feud|car_breakdown|camping_disaster|roommate|detention|bad_boss|tax_audit|wisdom|braces|burnt/, -1, `
    You will laugh about it one day. | Which day? | Not that one.
    I should not have laughed. I laughed.
    I have done that. Twice. In one week.
    We showed it at the crew party. Only once. By popular demand.
    There is a word for that. We cannot say it on air.
    I had to leave the desk. To laugh. In the corridor. With respect.
    And that is why I check my pockets.
    It builds character. | They have plenty. | More, then.
    Of all the days. | It is always of all the days.`],
  [/studio_light|deja_vu|radio_glitch|seen_that_extra|rain_only|sky_tear|control_room|show\/edge|stuck_in_lift/, 0, `
    We do not talk about that one. | Then why is it in the recap? | Good question.
    Nothing to see there. Look at the tree. It is a nice tree.
    Technical difficulties. That is all. Do not write to us.
    Who left that there? | It was not me. | I did not say it was.
    I filled in a form about that. The form was blank when I looked again.
    They looked right at us. | They did not. | Gus. They did.
    That has been repaired. Forget that you saw it.
    Everything is normal. | Say it more normally.`],
  [/lottery|windfall|inheritance|found_money|award|publish|patent|viral|lifelong_dream|goal_reached|business_success|art_exhibit/, 1, `
    I knew them before that. | You knew them before everything.
    I have asked for a loan. No answer yet.
    I practised the acceptance speech along with them. In the mirror.
    We had the tape running. Of course we had the tape running.
    Some people dream about that. {name} did it awake.
    Remember where you were when that happened. I was here. I am always here.
    I told everybody at the bus stop. | They were watching too. | They were.
    Somebody get {name} a bigger shelf.`],
  [/financial_hardship|stock_crash|bankrupt|job_loss|pay_cut|scam|business_failure|parent_job/, -2, `
    We turned down the canteen budget. Out of solidarity.
    They counted it three times. It did not get more.
    That was not fair. I have checked the tape, and it was not fair.
    A job is not a person. {name} is a person. I said so to the monitor.
    Somebody left a bag of groceries by the door. We know who. We will not tell.
    You start again. That is the trick. It is a terrible trick.
    I turned out my pockets. For a tape. That is how it felt.`],
  [/burglary|arrested|house_fire|natural_disaster|big_storm|police|lawsuit|courthouse/, -2, `
    We were there. We are always there. We could not do a thing.
    They stood outside and counted heads. Then they counted again.
    The neighbours came out in their slippers. All of them.
    They found the teapot. Not a scratch. It is still in use.
    I have never seen a street that quiet.
    I checked my own front door that night. Four times.`],
  [/pet_death|pet_farewell/, -2, `
    The bowl stayed on the floor for a month. We never said a word.
    We left the hair on the sofa. It is part of the set now.
    A very good animal. I want that in the minutes.
    Best co-star on the whole show. Never asked for a raise.
    Somebody still says hello to that corner of the kitchen.
    The whole crew came out to the tree. Even catering.
    I kept a toy. It squeaks. I do not squeak it.
    You would not think that something so small takes up so much room.`],
  [/funeral|family_member_death|friend_death|partner_death|grief|grave|remembrance|last_goodbye/, -2, `
    Somebody told a story and the whole room laughed. That is how it should be.
    They kept the coat on the hook for a long time.
    There was an empty chair. We did not move it.
    I looked up every scene they were in. It took me all night.
    They are still in the opening titles. We decided that.
    It is quiet without them. You can hear it on the tape.
    You do not get over it. You get round it. Slowly.
    So many people came. They had to bring more chairs.`],
  // The experiences of adventures.js.
  [/tadpoles|snail_race|goldfish_won|class_hamster|animal_shelter/, 1, `
    The snail had a favourite. It was itself.
    How many legs now? | Two. | Yesterday it had none. | It is a big week.
    I named one Gus. | Which one? | The one that does not move.
    A small animal is a big responsibility. That one ate a pencil.
    We could not get a release form signed. We got a paw.
    I have watched the whole race. It took a sandwich and a half.`],
  [/goose_attack|sheep_escape|horse_riding|wasp_picnic/, -1, `
    That animal had a plan.
    I have seen that goose before. | They all look the same. | Not to me.
    Our sound man still walks with a stick.
    Nobody was hurt. Except in the dignity.
    You are supposed to make yourself look big. | Did you? | I made myself look far away.
    The animal has asked for a second season.`],
  [/den_building|secret_club|treasure_map|sandcastle_prize|kite_day|sledging|skateboard|haunted_night/, 0, `
    Two chairs and a blanket. Best house they ever had.
    What was the password? | I am not allowed to say. | Gus. | It was "password".
    We put a camera in there. It took four snacks to get in.
    Every child is an architect until about four o’clock.
    Home when the lamps come on. That was the whole rulebook.
    I would like to go down that hill once more. | Your knees would not.
    Somebody should have worn a hat. Somebody always should have worn a hat.`],
  [/magic_show|the_recital|choir_solo|first_goal|high_score|spelling/, 1, `
    I clapped at the monitor. It did not help, but I clapped.
    They looked for one face in the audience. They found it.
    It was perfect. | There was a wrong note. | It was perfect, Gus.
    Row three filmed the whole thing. On the wrong side of the phone.
    I still do not know where the coin went.
    The bow at the end was longer than the piece.`],
  [/first_flight|first_train_alone|flying_lesson|solo_flight|night_ferry|night_train/, 1, `
    Window seat. As it should be.
    Nobody holds your hand. That is the whole point, and it is awful.
    I waved at every plane that day. To be sure.
    Four sandwiches for a journey of one hour. Somebody was loved.
    The camera was in the hand luggage. They made us explain it.
    You close your eyes in one place and open them in another. I still do not trust it.`],
  [/balloon_ride|skydive|big_wall|zip_line|rollercoaster|ferris_wheel/, 1, `
    We sent one camera up. It has not spoken since.
    I looked away. | For how long? | Is it over?
    Why would you do that? | For the view. | I have a postcard of the view.
    From up there you cannot see one single worry. You can see my car.
    The insurance people watched this one standing up.
    You could hear the scream on channel four.
    Down is the easy part. It is stopping that needs a plan.`],
  [/sail_lesson|sail_island|own_boat|canoe_trip|whale_watching|scuba_dive|surf_lesson|strait_swim|ice_fishing/, 1, `
    Left is port. | Is it? | In our boat we voted.
    We lost a microphone there. Some fish is very well informed.
    I get seasick from the footage.
    Salt in the sandwiches, salt in the shoes, big smile.
    The whale was wonderful. | You saw it? | I saw where it had been.
    The sea does not care who you are. I find that restful.
    There were nine kinds of blue. The camera has three.`],
  [/bike_tour|tandem|pilgrimage|walking_club|counting_stars|desert_night|cabin_weekend|lighthouse_stay/, 1, `
    The crew followed on foot. The crew would like a word.
    One blister for every village. They named them.
    I looked up too. For a whole minute. Then I had to sit down.
    You go a very long way to sit on a stone and eat an egg. Best egg of your life.
    Who steers a tandem? | Whoever is right. | So both. | So nobody.
    There is no signal out there. We had to describe it to each other.`],
  [/mushroom_hunt|berry_picking|grape_harvest|giant_pumpkin|first_honey|bee_course|sourdough|wine_tasting/, 1, `
    One for the basket, one for the mouth. That is just mathematics.
    That thing in the jar has a name. | The bread? | It is called Kevin and it is hungry.
    I detect a note of plum. | That is a grape, Gus.
    They sent us a jar. It is my jar now.
    Purple fingers for a week. Worth it.
    It was bigger than the wheelbarrow. We filmed the wheelbarrow giving up.
    The bees have not signed anything. The bees do as they like.`],
  [/found_fossil|rare_bird|plant_tree|tree_grown/, 1, `
    A hundred and sixty million years under a rock, and then: hello.
    I looked for one my whole childhood. I have a drawer full of ordinary stones.
    Our camera scared it off. We apologised in writing.
    That tree will be on air longer than we will.
    Stand still long enough and something always happens.`],
  [/open_mic|comedy_set|form_band|band_gig|band_reunion|busking|join_choir|choir_concert|poetry_reading|karaoke|silent_disco/, 1, `
    I bought the shirt. There were only six shirts.
    The drummer was early. | To the rehearsal? | To every beat.
    One person laughed. It only takes one.
    I know all the words. I am asked not to.
    They were too loud. I would not have changed a thing.
    Without the headphones it is forty people breathing. With them, it is Saturday.
    Somebody threw a coin. Somebody else threw a button. A fair review.`],
  [/amateur_play|opening_night|film_extra|film_premiere|local_radio|newspaper_photo|author_signing|photo_exhibition|portrait_sitting|life_drawing/, 1, `
    An actor, on our show. I felt a little jealous.
    They were in a film! | For how long? | An ear and a half.
    Everybody forgot one line. The curtain forgot two.
    Somebody else’s camera. I did not care for it.
    It is a very good likeness. | Of whom? | We are still working on that.
    Fame at last. | Gus, they are on every day. | They do not know that!`],
  [/circus|opera_night|ballet_seat|museum_night|open_air_cinema/, 1, `
    Two rows in front of me there was a hat. I saw a very good hat.
    I cried at the end. I do not know what it was about.
    The clown looked straight into camera six. Straight into it.
    There were four intervals. I liked all four.
    We are not allowed to film the show. So here is a face, watching a show. Better.`],
  [/pub_quiz|quiz_final|escape_room|murder_mystery|tv_quiz|auction|craft_stall|flea_market/, 1, `
    I knew that one! | You did not. | I knew it afterwards.
    Nobody likes the person who wants to check the rules. | Hello, Dot.
    They got out with four seconds left. Our cameraman is still in there.
    He only wanted to scratch his ear. | Who? | The man with the piano.
    Three coins for a lamp. It does not work. It was never about the lamp.`],
  [/pen_pal|bottle_|wrong_number|old_letter|mistaken_identity/, 0, `
    Real ink. You can see where they stopped to think.
    A stranger is only somebody who has not written back yet. | Who said that? | A stranger.
    I threw a bottle in once. It came back. Same afternoon.
    Somebody walked to a letterbox for that. In the rain, I like to think.
    Read it again. | It is private. | Read it again quietly.`],
  [/ancestral_village|family_tree|family_quilt|cousin_visit|recipe|surprise_visit/, 1, `
    Everybody in that village has the same nose. We ran out of close-ups.
    There is always one cousin that nobody can explain.
    A hundred years, and they still argue about the salt.
    They stood at the gate and just laughed. For a whole minute.
    My family tree is a bush. | A small one? | A hedge.`],
  [/teach_drive|grandkid_game|tablet_lesson|reading_aloud|school_talk/, 1, `
    The right foot of the passenger did most of the work.
    You explain it once. Then you explain it to yourself.
    What does this button do? | We do not know, Gus. Nobody does.
    They let the little one win. | Did they? | No.
    A whole room, listening. I have wanted that all my career.`],
  [/old_car_rally|model_railway|railway_open_day|build_cabin|restore_clock|ship_in_bottle/, 1, `
    There was one screw left over. There is always one screw left over.
    It took eleven weekends. | Could one buy it? | Do not ever say that in there.
    The 8.15 left on time. It is four centimetres long.
    How does the ship get in there? | Slowly. | And the crew?
    It ticks now. It is wrong, but it ticks.
    Hands that know what they are doing. I could watch that all day. I did.`],
  [/missed_flight|lost_luggage|wrong_train|airport_night|parking_ticket|basement_flood|smoke_alarm|suit_split|lost_in_forest|stage_fright/, -1, `
    One day this will be a very good story. | When? | Not today.
    The suitcase had a lovely week in Oslo.
    I shouted at the screen. It was the other platform.
    Our camera found the water first. It was our best camera.
    I heard the rip. We all heard the rip.
    Three in the morning, one small beep. Every fourteen seconds.
    Nobody died. Two people sulked.
    Laugh now or laugh later. I started right away.`],
  [/town_council|give_away|soup_kitchen|repair_cafe|cleanup/, 1, `
    Three hours about a bench. And do you know, it is a good bench.
    Somebody has to. It is always the same somebody.
    Box after box, out of the door. The room got bigger. So did they.
    No medal for that. I made one from a bottle top.
    They fixed forty toasters. I brought mine. It is now a radio.
    You can tell a town by who stays to stack the chairs.`],
];
const TOPICS = ABOUT.map(([re, min, text]) => ({ re, min, lines: pool(text) }));
export const ALL = [...Object.entries(FRAME), ...Object.entries(MOOD), ...Object.entries(BIO), ...TOPICS.map(t => [String(t.re), t.lines])];

const GRAVE = /child_death|diagnosis|pregnancy_loss|dementia|grief_|cancer_diagnosis|depression|addiction_onset|premature_death/;
/** Dot and Gus for one recap. `r`: the random numbers of that recap; no quip comes twice until its whole pool was used. */
export function makeHosts(r, name) {
  const used = new Set(), fill = t => t.replaceAll('{name}', name);
  const draw = list => { let free = list.filter(q => !used.has(q[0])); if (!free.length) free = list; const q = free[(r() * free.length) | 0]; used.add(q[0]); return q; };
  const cast = (q, k) => q.map((t, i) => [(k + i) % 2, fill(t)]);
  return {
    frame: k => cast(draw(FRAME[k]), 0),
    /** What they say about an item of the recap: [[host, text], …]. `k`: who starts. */
    about(x, k) {
      const mood = Math.max(-2, Math.min(2, x.tone || 0)), keys = [x.id, x.entry.sceneId, x.entry.location].filter(Boolean); if (keys.some(s => GRAVE.test(s))) return cast(draw(MOOD.grave), k);
      // the event itself knows best, then the scene, then the place; a sad day takes only lines written for sad days
      const fits = s => TOPICS.filter(t => t.re.test(s) && t.min <= mood && (mood > -1 || t.min < 0)), topic = (x.id ? [x.about || x.id] : keys).map(fits).find(l => l.length), p = r();
      return cast(draw(topic && p < 0.7 ? topic[(r() * topic.length) | 0].lines : MOOD[x.plain ? 'plain' : mood]), k);
    },
  };
}
