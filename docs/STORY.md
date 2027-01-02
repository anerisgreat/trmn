# What people say

The subtitles, the thoughts and the talk box come from a very small language model that runs in the page. This is what we learned about it (December 2026).

## The model
TinyStories models (Eldan and Li, 2023) are trained only on stories for small children. Two families: the plain ones continue a story; the *Instruct* ones were trained on stories with a header:

```
Words: soup, table, warm
Summary: Tom and his friend Lily eat soup in the kitchen and talk about the snow.
Story:
```

The header steers them. Six scenes, 24 lines each; *topic* = the line has to do with the scene, *strangers* = it speaks to somebody who is not there:

| Model | Prompt | Topic | Strangers |
|---|---|---|---|
| 1M (before) | "X stood there and said:" | 33 % | 28 % |
| 1M | the same, names it knows | 35 % | 12 % |
| 1M | told as a story | 42 % | 2 % |
| 3M / 8M / 28M / 33M | told as a story | 81 / 72 / 69 / 73 % | 0-1 % |
| Instruct-3M | with a summary | 90 % | 0 % |
| **Instruct-8M (used)** | with a summary | **92 %** | **0 %** |
| Instruct-28M / 33M | with a summary | 92 / 85 % | 0 % |

Bigger does not help. The framing does.

## Names
Names confuse it badly. It knows about two hundred common ones; at any other name it changes the subject or invents a person. So everybody in a scene gets a stand-in name that it knows, of the right sex and all different, and the real one is put back before anybody reads it. The history of a conversation is kept in stand-in names.

## Surroundings
`scenario.js` builds the summary from the place, what the star is doing, who is there and what they are to each other, the weather, the season, the meal, the hobby, what happened lately, and what the life has left in the speaker. Each round of lines picks another of these as the topic, so a dinner is about the soup, then the snow, then the lost job.

`judge()` throws lines away that name strangers, repeat, talk of mummy and toys among adults, or make no sentence. Alone, the star thinks instead of speaking: in italics, without a voice.

## What a life leaves in the talk
Personality reaches the model as one adjective ("a nervous man"), so giving it the traits of today instead of those at birth changed the prompt of only one scene in six. What does work is to say it: every mark has a sentence and three words (`STAYS`), used when the scene is about it, as background, or as a later subject of a long scene. The adjective now also follows what has changed since birth. `check-story.mjs` plays scenes twice with the same dice, with and without the marks, and counts lines that have to do with them; foreign marks are the control.

## The engine
`ui/story.js` runs GPT-Neo directly: int8 weights, the WASM kernel of the voice, a KV cache. The vocabulary is cut from 50,257 to 12,906 pieces (`scripts/story-vocab.txt`), 108 MB become 10. Its results equal the original to rounding. Loading takes 70 ms, a word about 7 ms. `scripts/pack-story.py` packs it, `scripts/check-story.mjs --show` prints lines.
