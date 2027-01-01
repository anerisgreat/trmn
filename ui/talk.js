// talk.js — speak to the star. They hear a voice from the sky and answer it. The story teller (story-worker.js) knows where they
// are and what they are doing; nothing is fetched until the box is focused for the first time.
export function initTalk({ form, input, reply, who, ask, warm, onSpeak, onReply = () => 0 }) {
  let busy = false, hide = 0, warmed = false;
  const say = (t, note) => { clearTimeout(hide); reply.className = note ? 'note' : ''; reply.textContent = t; }, later = ms => { hide = setTimeout(() => { reply.textContent = ''; }, ms); };
  input.addEventListener('focus', () => { if (!warmed) { warmed = true; warm(); } });
  form.addEventListener('submit', async ev => {
    ev.preventDefault(); const text = input.value.trim(); if (!text || busy) return;
    busy = true; input.value = ''; say(`${who().first} looks around…`, true); const out = await ask(text);
    if (out == null) { say(`${who().first} can't hear you on this set.`, true); later(6000); }
    else { say(out || '…'); onSpeak(true); const hold = await onReply(out); setTimeout(() => onSpeak(false), Math.max(900, hold * 1000)); later(9000); }
    busy = false;
  });
}
