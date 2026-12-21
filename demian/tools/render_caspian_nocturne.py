import math
import subprocess
import sys
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np


RATE = 44100
PULSE = 60 / (54 * 3)
CHORDS = [
    (40, 47, 55, 59, 66), (36, 43, 52, 59, 62), (43, 50, 57, 59, 62), (38, 45, 54, 57, 64),
    (33, 40, 52, 55, 60), (35, 42, 51, 57, 63), (36, 43, 52, 59, 64), (38, 45, 50, 54, 60),
    (43, 50, 55, 59, 62), (42, 50, 57, 62, 64), (40, 47, 55, 59, 66), (35, 42, 54, 59, 62),
    (36, 43, 52, 59, 62), (33, 40, 52, 55, 60), (38, 45, 52, 57, 62), (38, 45, 54, 60, 62),
    (43, 50, 55, 59, 66), (42, 49, 54, 59, 62), (36, 43, 55, 59, 64), (35, 42, 51, 57, 63),
    (33, 40, 52, 55, 60), (36, 43, 55, 59, 62), (35, 42, 52, 57, 64), (35, 42, 51, 57, 63),
]
THEME = [
    [(0, 71, 2.8), (3, 66, 1), (4, 67, 1.8)], [(0, 76, 4), (4.5, 74, 1.5)],
    [(0, 69, 1.5), (1.5, 71, 3.3), (5, 67, .9)], [(0, 66, 4.5)],
    [(1, 64, 1), (2, 67, .9), (3, 72, 2.8)], [(0, 71, 2.7), (3, 69, 1.5), (4.5, 66, 1.5)],
    [(0, 67, 3.5), (4, 64, 1.8)], [(0, 62, 3), (4, 66, 1), (5, 69, .9)],
    [(0, 71, 2.8), (3, 79, 2), (5, 78, .9)], [(0, 74, 4), (4, 69, 1), (5, 71, .9)],
    [(0, 76, 3.6), (4, 74, 1), (5, 71, .9)], [(0, 66, 2.9), (3, 74, 3)],
    [(0, 72, 1.5), (1.5, 71, 1.4), (3, 67, 2.8)], [(0, 64, 2.5), (3, 69, 2.9)],
    [(0, 76, 3.7), (4, 74, 1.9)], [(0, 72, 3), (3, 69, 2), (5, 66, .9)],
    [(0, 71, 2.7), (3, 78, 1), (4, 79, 1.9)], [(0, 83, 4), (4.5, 81, 1.4)],
    [(0, 76, 1.5), (1.5, 79, 2.3), (4, 76, 1.8)], [(0, 75, 4.7)],
    [(0, 72, 2), (2, 71, 1), (3, 69, 2.9)], [(0, 67, 3.7), (4, 64, 1.7)],
    [(0, 66, 2.9), (3, 64, 3)], [(0, 63, 3.2), (4.5, 66, 1.4)],
]


def compose():
    rng = np.random.default_rng(164)
    size = round(len(CHORDS) * PULSE * 6 * RATE)
    mix = np.zeros((2, size + 8 * RATE))

    def voice(kind, beat, key, length, level, pan):
        start = round((beat * PULSE + rng.uniform(.002, .013)) * RATE)
        held = length * PULSE
        pad = kind in ('bow', 'air')
        t = np.arange(round((held + (1.1 if pad else 1.8)) * RATE)) / RATE
        f = 440 * 2 ** ((key - 69) / 12)
        phase = math.tau * f * t
        if pad:
            phase += .15 * np.sin(math.tau * rng.uniform(4.5, 5.2) * t + rng.random() * 6)
            attack = .39 if kind == 'air' else .25
            envelope = np.minimum(t / attack, 1) * np.exp(-3.9 * np.maximum(0, t - held))
            envelope *= .84 + .16 * np.sin(2.6 * t - .8)
            tone = np.zeros_like(t)
            for h in range(1, 11):
                weight = (.23 + 1.4 * np.exp(-((h*f - 790) / 160)**2)
                          + .53 * np.exp(-((h*f - 1220) / 230)**2)) if kind == 'air' else 1
                tone += weight * np.sin(phase * h + rng.uniform(0, math.tau)) / h ** 1.55
        else:
            envelope = (1 - np.exp(-t * 210)) * np.exp(-t * (.68 + f / 1900))
            envelope *= np.exp(-3.4 * np.maximum(0, t - held))
            tone = .65 * np.sin(phase) + .35 * np.sin(phase * 1.0018)
            for partial, gain in ((2.001, .36), (3.006, .17), (4.016, .08), (5.029, .04)):
                tone += gain * np.exp(-t * partial * .55) * np.sin(phase * partial)
            if kind == 'glass':
                tone += .27 * np.sin(phase * 2.72) * np.exp(-2 * t)
        envelope[-512:] *= np.linspace(1, 0, 512)
        wavelet = tone * envelope * level * rng.uniform(.92, 1.06)
        for channel, side in enumerate((-1, 1)):
            mix[channel, start:start+len(t)] += wavelet * math.sqrt(.5 + side * pan * .5)

    for bar, (chord, phrase) in enumerate(zip(CHORDS, THEME, strict=True)):
        start = bar * 6
        energy = .52 + .46 * math.sin(math.pi * bar / 26) ** 2
        order = (0, 2, 3, 4, 2, 3) if bar % 2 == 0 else (0, 1, 3, 2, 4, 3)
        for i, index in enumerate(order):
            if (bar < 4 or bar >= 20) and i in (1, 5):
                continue
            voice('felt', start + i, chord[index], 4.4 if i == 0 else 2.6,
                  (.53 if i == 0 else .30 if i == 3 else .22) * energy, -.35 + index * .12)
        for offset, note, sustain in phrase:
            voice('felt', start + offset, note, sustain, .55, .08)
            if 8 <= bar < 21:
                voice('bow', start + offset, note - 12, sustain * .83, .21, -.21)
        if bar in (1, 6, 8, 12, 16, 17, 21):
            voice('glass', start + .08, phrase[0][1] + 12, 5, .095, .43)
        if 2 <= bar < 23:
            voice('bow', start, chord[0], 5.55, .29 * energy, -.15)
            for n in (2, 3, 4):
                voice('bow', start, chord[n], 5.68, .105 * energy, (-1)**n * .56)
                if 6 <= bar < 21:
                    voice('air', start, chord[n] + 12, 5.55, .13 * energy, (-1)**n * -.44)

    mix[:, :8 * RATE] += mix[:, size:]
    stereo = mix[:, :size].copy()
    total = np.fft.rfft(stereo.mean(axis=0))
    for ch in range(2):
        time = np.arange(3 * RATE) / RATE
        hall = rng.normal(size=len(time)) * np.exp(-time * 2.15)
        hall = np.convolve(hall, np.hanning(12), mode='same')
        hall[:int(.033 * RATE)] = 0
        impulse = np.fft.rfft(hall, size)
        stereo[ch] += np.fft.irfft(total * impulse, size) * .17 / np.linalg.norm(hall)
        stereo[ch] += .092 * np.roll(mix[1-ch, :size], round(PULSE * (1.5 + .5 * ch) * RATE))
    return np.int16(stereo.T * (29000 / np.max(np.abs(stereo))))


def render(output):
    with TemporaryDirectory() as work:
        source = str(Path(work) / 'nocturne.wav')
        with wave.open(source, 'wb') as writer:
            writer.setparams((2, 2, RATE, 0, 'NONE', 'not compressed'))
            writer.writeframes(compose().astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', source, '-af',
                        'loudnorm=I=-18:LRA=12:TP=-2', '-ar', str(RATE), '-c:a', 'libmp3lame',
                        '-b:a', '96k', '-metadata', 'title=Caspian Nocturne', '-metadata',
                        'artist=Demian', str(output)], check=True)


if __name__ == '__main__':
    render(sys.argv[1])
