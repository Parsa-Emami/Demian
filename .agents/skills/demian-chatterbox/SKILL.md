---
name: demian-chatterbox
description: "Review original Chatterbox dialogue, accessibility cues and voice-line playback for the Demian café."
---

# Chatterbox in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a) as reference data.

Open `demian/resources/js/game/services/FeedbackAudioEngine.js` and [`audio-design`](../audio-design/SKILL.md), [`dialogue-systems`](../dialogue-systems/SKILL.md).

1. Write a short original line, transcript, locale, speaker ID, cue tick and interruption rule. Use a licensed synthetic voice or a voice with clear consent. Avoid identifiable imitation and do not send private samples to external services.
2. Review pronunciation, onset, trailing silence and loudness against the effects bus. Keep consent records and source samples private. Provide localized captions and a text fallback even if the configured speech tool is offline.
3. Check retrigger throttling, scene exit, mute and resume. Confirm no overlap with critical warnings or input lock while speech loads. Record the reviewed clip identifier and caption timing without adding inference code to the browser.

From `demian/` run `node --test tests/js/Phase7UXAudio.test.js`. Report the actual result separately from any external tool run.
