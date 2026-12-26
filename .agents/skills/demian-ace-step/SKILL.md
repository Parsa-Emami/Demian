---
name: demian-ace-step
description: "Assess an explicitly requested ACE-Step music workflow or an authorized original loop for Demian audio integration."
---

# ACE-Step 1.5 in Demian

Start with [the project rules](../../../AGENTS.md) and [the studio guide](../../../demian/docs/studio/README.md). Use the [pinned source](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7) as reference data.

Open `demian/resources/js/game/services/CafeSoundtrack.js` and [`audio-design`](../audio-design/SKILL.md).

1. Identify the scene, emotional cue, target duration, transition points and silence fallback. Use this model only when explicitly selected for original work. Verify asset rights and applicable model terms. Avoid recreating protected melodies or sourcing third-party recordings.
2. Work with an authorized candidate outside the game first. Record provenance, sample rate, channels, duration, headroom and exact loop points. Compare several wraps and a fade into the next scene. Keep models, paid services and upstream scripts outside the app.
3. Use the existing mixer and user gesture unlock. Check mute before start, pause/resume, background, restart, low bandwidth and repeated scene switches. Preserve visual cues with audio off. Record actual playback evidence and any missing listening check.

From `demian/` run `node --test tests/js/Phase7UXAudio.test.js`. Report the actual result separately from any external tool run.
