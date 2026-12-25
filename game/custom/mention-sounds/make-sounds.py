"""Makes the mention sounds of titantf/titan#2013 from nothing but arithmetic.

    python make-sounds.py <output folder>

Needs numpy and ffmpeg. Writes one mono 44.1 kHz mp3 per sound, all with the
same loudness and none longer than 3 seconds, and prints the table rows of
CREDITS.md. No recording or sample goes in: every sound is built here.
"""

import hashlib
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 44_100
MAX_SECONDS = 3.0
# Loudest 400 ms of every sound, K-weighted as in ITU-R BS.1770, in LUFS.
LOUDNESS = -17.0
PEAK = 10 ** (-1.5 / 20)


def note(name):
    """Frequency of a note such as "F#5"."""
    steps = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
    pitch = steps[name[0]] + (name[1] == "#") + 12 * (int(name[-1]) + 1)
    return 440.0 * 2 ** ((pitch - 69) / 12)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def fade(t, attack, decay):
    """Rises in `attack` seconds, then falls to 1/e every `decay` seconds."""
    return np.minimum(t / attack, 1.0) * np.exp(-t / decay)


def sweep(frequency):
    """A sine whose frequency is given for every sample."""
    return np.sin(2 * np.pi * np.cumsum(frequency) / RATE)


def struck(frequency, seconds, partials, attack=0.002):
    """A struck bar, bell or string: (ratio, level, decay) for each partial."""
    t = clock(seconds)
    return sum(
        level * np.sin(2 * np.pi * frequency * ratio * t) * fade(t, attack, decay)
        for ratio, level, decay in partials
    )


def noise(seconds, low, high, decay, seed, attack=0.001):
    """A short burst of noise between two frequencies."""
    t = clock(seconds)
    spectrum = np.fft.rfft(np.random.default_rng(seed).standard_normal(len(t)))
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    spectrum *= 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    burst = np.fft.irfft(spectrum, len(t))
    return burst / np.max(np.abs(burst)) * fade(t, attack, decay)


def mix(seconds, *parts):
    """Puts (start, sound, level) together in one track."""
    out = np.zeros(int(seconds * RATE))
    for start, sound, level in parts:
        at = int(start * RATE)
        end = min(len(out), at + len(sound))
        out[at:end] += level * sound[: end - at]
    return out


def room(sound, amount, decay, seed):
    """A little room around a sound."""
    tail = noise(decay * 5, 300, 6000, decay, seed)
    size = len(sound) + len(tail)
    wet = np.fft.irfft(np.fft.rfft(sound, size) * np.fft.rfft(tail, size), size)
    wet = wet[: len(sound)]
    return sound + amount * wet * np.max(np.abs(sound)) / np.max(np.abs(wet))


BELL = ((1, 1, 0.5), (2.0, 0.5, 0.3), (3.01, 0.3, 0.18), (4.2, 0.15, 0.1))
MALLET = ((1, 1, 0.16), (3.93, 0.3, 0.05), (9.2, 0.1, 0.02))
SOFT = ((1, 1, 0.22), (2, 0.25, 0.12), (3, 0.06, 0.06))
GLASS = ((1, 1, 0.7), (2.32, 0.35, 0.4), (4.25, 0.2, 0.2), (6.63, 0.08, 0.1))
COMB = ((1, 1, 0.55), (2, 0.35, 0.35), (5.4, 0.18, 0.08), (8.9, 0.06, 0.04))


def titan():
    """Titan's own: a low strike of metal and two rising bells."""
    low = struck(note("D3"), 1.6, ((1, 1, 0.35), (2, 0.6, 0.3), (2.76, 0.4, 0.2)))
    dry = mix(
        1.7,
        (0, low, 0.7),
        (0, noise(0.1, 1500, 6000, 0.012, 1), 0.25),
        (0.09, struck(note("A4"), 1.4, BELL), 0.6),
        (0.22, struck(note("F#5"), 1.4, BELL), 0.8),
    )
    return room(dry, 0.18, 0.2, 2)


def bubble(start, end, seconds):
    t = clock(seconds)
    rise = start * (end / start) ** (t / seconds)
    return sweep(rise) * fade(t, 0.004, seconds / 2.2)


def skype():
    """Round bubbles that rise."""
    return mix(
        0.75,
        (0, bubble(260, 620, 0.16), 0.8),
        (0.13, bubble(360, 900, 0.16), 0.9),
        (0.29, bubble(300, 1150, 0.3), 1.0),
    )


def teams():
    """Three soft mallets."""
    return room(
        mix(
            1.0,
            (0, struck(note("G4"), 0.8, SOFT, 0.005), 0.8),
            (0.11, struck(note("B4"), 0.8, SOFT, 0.005), 0.8),
            (0.22, struck(note("E5"), 0.8, SOFT, 0.005), 1.0),
        ),
        0.12,
        0.12,
        3,
    )


def pluck(frequency, seconds):
    t = clock(seconds)
    tone = np.sin(2 * np.pi * frequency * t + 1.4 * np.exp(-t / 0.03) * np.sin(4 * np.pi * frequency * t))
    return tone * fade(t, 0.003, 0.07)


def discord():
    """Two short round plucks, the second one lower."""
    return mix(0.6, (0, pluck(note("A5"), 0.3), 0.8), (0.12, pluck(note("D5"), 0.4), 1.0))


def whatsapp():
    """A short whistle in two steps."""
    t = clock(0.4)
    pitch = np.where(t < 0.12, 1250 + 2600 * t, 1900 - 900 * (t - 0.12))
    whistle = sweep(pitch) + 0.12 * sweep(2 * pitch)
    shape = np.minimum(t / 0.012, 1) * np.where(t < 0.12, 1, np.exp(-(t - 0.12) / 0.09))
    gap = 1 - 0.8 * np.exp(-(((t - 0.12) / 0.012) ** 2))
    return whistle * shape * gap


def telegram():
    """One light drop of glass with an echo."""
    drop = struck(note("B5"), 0.8, ((1, 1, 0.13), (2.7, 0.25, 0.05)))
    return mix(0.9, (0, drop, 1.0), (0.15, drop, 0.25), (0.3, drop, 0.08))


def slack():
    """A brush, then three dry knocks."""
    knock = struck(820, 0.2, ((1, 1, 0.022), (2.4, 0.5, 0.012)))
    return mix(
        0.65,
        (0, noise(0.16, 2500, 9000, 0.05, 4, 0.05), 0.35),
        (0.15, knock, 1.0),
        (0.26, knock, 0.75),
        (0.35, struck(1090, 0.2, ((1, 1, 0.03), (2.4, 0.5, 0.012))), 1.0),
    )


def msn():
    """Three bright bells that fall and rise."""
    return room(
        mix(
            1.4,
            (0, struck(note("G5"), 1.1, BELL), 0.8),
            (0.13, struck(note("C5"), 1.1, BELL), 0.7),
            (0.26, struck(note("A5"), 1.1, BELL), 0.9),
        ),
        0.15,
        0.2,
        5,
    )


def voice(start, end, seconds, formants):
    """A buzz through the resonances of a mouth."""
    t = clock(seconds)
    pitch = np.linspace(start, end, len(t))
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    out = np.zeros(len(t))
    for harmonic in range(1, 26):
        f = harmonic * pitch
        level = sum(a / (1 + ((f - at) / width) ** 2) for at, width, a in formants)
        out += level / harmonic**0.5 * np.sin(harmonic * phase)
    return out * np.minimum(t / 0.015, 1) * np.minimum((seconds - t) / 0.05, 1)


def icq():
    """A little robot that says two notes, the second one lower."""
    return mix(
        0.65,
        (0, voice(300, 330, 0.17, ((650, 120, 1), (1200, 150, 0.5))), 0.9),
        (0.25, voice(235, 200, 0.32, ((420, 90, 1), (850, 120, 0.4))), 1.0),
    )


def steam():
    """A puff of steam and two low mallets."""
    return mix(
        0.9,
        (0, noise(0.3, 3000, 9000, 0.06, 6, 0.02), 0.22),
        (0.05, struck(note("E4"), 0.7, SOFT), 0.9),
        (0.17, struck(note("C5"), 0.7, SOFT), 1.0),
    )


def wood_knock():
    knock = struck(410, 0.35, ((1, 1, 0.04), (2.57, 0.6, 0.02), (4.9, 0.25, 0.01)))
    knock = knock + 0.3 * noise(0.35, 300, 2500, 0.012, 7)
    return room(mix(0.7, (0, knock, 0.9), (0.2, knock, 1.0)), 0.1, 0.06, 8)


def water_drop():
    t = clock(0.22)
    drop = sweep(520 + 1500 * (t / 0.22) ** 2) * fade(t, 0.002, 0.06)
    dry = mix(1.2, (0, drop, 1.0), (0.12, bubble(900, 1700, 0.08), 0.35))
    return room(dry, 0.3, 0.2, 9)


def marimba():
    return room(
        mix(
            1.1,
            (0, struck(note("C5"), 0.8, MALLET), 0.9),
            (0.13, struck(note("G5"), 0.8, MALLET), 0.9),
            (0.26, struck(note("E5"), 0.8, MALLET), 1.0),
        ),
        0.12,
        0.12,
        10,
    )


def square(frequency, seconds, decay):
    t = clock(seconds)
    tone = sum(np.sin(2 * np.pi * frequency * n * t) / n for n in (1, 3, 5, 7))
    return tone * fade(t, 0.001, decay)


def arcade_coin():
    return mix(
        0.8,
        (0, square(note("G5"), 0.07, 0.5), 0.8),
        (0.07, square(note("D6"), 0.7, 0.16), 1.0),
    )


def music_box():
    tune = (("E6", 0), ("G6", 0.16), ("D6", 0.32), ("C6", 0.48), ("G5", 0.48))
    notes = [(at, struck(note(name), 1.4, COMB), 0.8) for name, at in tune]
    return room(mix(2.0, *notes), 0.15, 0.25, 11)


def sonar():
    t = clock(2.2)
    ping = np.sin(2 * np.pi * 980 * t) * fade(t, 0.006, 0.28)
    dry = mix(2.4, (0, ping, 1.0), (0.55, ping, 0.22), (1.1, ping, 0.06))
    return room(dry, 0.25, 0.4, 12)


def crystal_glasses():
    run = ("C6", "E6", "G6", "B6", "D7")
    notes = [
        (0.09 * at, struck(note(name), 1.8, GLASS), 0.7 + 0.05 * at)
        for at, name in enumerate(run)
    ]
    return room(mix(2.2, *notes), 0.2, 0.3, 13)


def brass(frequency, seconds):
    t = clock(seconds)
    bright = np.minimum(t / 0.05, 1)
    shake = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t / 0.4, 1)
    phase = 2 * np.pi * np.cumsum(frequency * shake) / RATE
    tone = sum(bright ** (n / 3) / n**1.1 * np.sin(n * phase) for n in range(1, 13))
    return tone * np.minimum(t / 0.02, 1) * np.minimum((seconds - t) / 0.12, 1)


def golden_fanfare():
    chord = [(0.42, brass(note(name), 1.2), 0.45) for name in ("D4", "A4", "D5", "F#5")]
    dry = mix(
        2.3,
        (0, brass(note("D4"), 0.15), 0.8),
        (0.14, brass(note("A4"), 0.15), 0.8),
        (0.28, brass(note("D5"), 0.15), 0.8),
        *chord,
        (0.42, struck(note("D6"), 1.6, BELL), 0.5),
    )
    return room(dry, 0.2, 0.3, 14)


# File name, then the item or free sound it is.
SOUNDS = (
    ("free_titan", "Free: Titan", titan),
    ("free_skype", "Free: Skype", skype),
    ("free_teams", "Free: Microsoft Teams", teams),
    ("free_discord", "Free: Discord", discord),
    ("free_whatsapp", "Free: WhatsApp", whatsapp),
    ("free_telegram", "Free: Telegram", telegram),
    ("free_slack", "Free: Slack", slack),
    ("free_msn", "Free: MSN Messenger", msn),
    ("free_icq", "Free: ICQ", icq),
    ("free_steam", "Free: Steam", steam),
    ("wood_knock", "Mention Sound: Wood Knock", wood_knock),
    ("water_drop", "Mention Sound: Water Drop", water_drop),
    ("marimba", "Mention Sound: Marimba", marimba),
    ("arcade_coin", "Mention Sound: Arcade Coin", arcade_coin),
    ("music_box", "Mention Sound: Music Box", music_box),
    ("sonar", "Mention Sound: Sonar", sonar),
    ("crystal_glasses", "Mention Sound: Crystal Glasses", crystal_glasses),
    ("golden_fanfare", "Mention Sound: Golden Fanfare", golden_fanfare),
)


def k_weight(f):
    """Gain of the two BS.1770 filters at each frequency, for 44.1 kHz."""
    z = np.exp(-2j * np.pi * f / RATE)

    def biquad(b, a):
        return (b[0] + b[1] * z + b[2] * z**2) / (a[0] + a[1] * z + a[2] * z**2)

    # The analogue prototypes of BS.1770, for this sample rate.
    k = np.tan(np.pi * 1681.974450955533 / RATE)
    q, high = 0.7071752369554196, 10 ** (3.999843853973347 / 20)
    band = high**0.4996667741545416
    a0 = 1 + k / q + k * k
    shelf = biquad(
        (
            (high + band * k / q + k * k) / a0,
            2 * (k * k - high) / a0,
            (high - band * k / q + k * k) / a0,
        ),
        (1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0),
    )
    k = np.tan(np.pi * 38.13547087602444 / RATE)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    cut = biquad((1, -2, 1), (1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0))
    return np.abs(shelf * cut)


def loudness(sound):
    """The loudest 400 ms in LUFS."""
    padded = np.concatenate([np.zeros(RATE // 2), sound, np.zeros(RATE // 2)])
    spectrum = np.fft.rfft(padded)
    f = np.fft.rfftfreq(len(padded), 1 / RATE)
    power = np.cumsum(np.fft.irfft(spectrum * k_weight(f), len(padded)) ** 2)
    window = int(0.4 * RATE)
    return -0.691 + 10 * np.log10(np.max(power[window:] - power[:-window]) / window)


def level(sound):
    """The same loudness for all; a soft limit keeps the peak in bounds."""
    sound = sound / np.max(np.abs(sound))
    gain = 1.0
    for _ in range(60):
        out = PEAK * np.tanh(gain * sound)
        gain *= 10 ** ((LOUDNESS - loudness(out)) / 20)
    return out


def main():
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for slug, item, make in SOUNDS:
        sound = level(make())
        ramp = int(0.02 * RATE)
        sound[-ramp:] *= np.linspace(1, 0, ramp)
        seconds = len(sound) / RATE
        assert seconds <= MAX_SECONDS, slug
        assert abs(loudness(sound) - LOUDNESS) < 0.3, (slug, loudness(sound))
        path = folder / f"{slug}.mp3"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1"]
            + ["-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "96k"]
            + ["-fflags", "+bitexact", "-flags:a", "+bitexact", str(path)],
            input=sound.astype("<f4").tobytes(),
            check=True,
        )
        data = path.read_bytes()
        print(
            f"| `sound/Titan2.1/Content/Items/107/{slug}.mp3` | {item} "
            f"| {seconds:.2f} s | {len(data)} | {hashlib.sha256(data).hexdigest()} |"
        )


if __name__ == "__main__":
    main()
