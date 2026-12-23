//! Microsoft ADPCM (WAV format 2), which some of the older sounds use.

/// How fast a voice's step grows or shrinks after each 4-bit step.
const ADAPT: [i64; 16] = [
    230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230,
];
/// The predictors every file has, first and second factor.
const FACTORS: [(i64, i64); 7] = [
    (256, 0),
    (512, -256),
    (0, 0),
    (192, 64),
    (240, 0),
    (460, -208),
    (392, -232),
];
const MIN_STEP: i64 = 16;
/// Only a broken file gets this far.
const MAX_STEP: i64 = 1 << 24;
/// Bytes of a block's header for each channel.
const HEADER: usize = 7;

struct Voice {
    factors: (i64, i64),
    step: i64,
    last: i64,
    before: i64,
}

fn sample(value: i64) -> f32 {
    value as f32 / 32768.0
}

impl Voice {
    fn next(&mut self, nibble: u8) -> f32 {
        let code = i64::from(nibble);
        let signed = if code >= 8 { code - 16 } else { code };
        let guess = (self.last * self.factors.0 + self.before * self.factors.1) >> 8;
        let value = (guess + signed * self.step).clamp(-32768, 32767);
        self.before = self.last;
        self.last = value;
        self.step = ((ADAPT[usize::from(nibble & 15)] * self.step) >> 8).clamp(MIN_STEP, MAX_STEP);
        sample(value)
    }
}

/// The samples of `data`, the channels taking turns. `None` when it is not
/// what the header promised.
pub fn decode(data: &[u8], block: usize, channels: usize) -> Option<Vec<f32>> {
    if !(1..=2).contains(&channels) || block <= HEADER * channels {
        return None;
    }
    let mut out = Vec::with_capacity(data.len() * 2);
    for block in data.chunks(block) {
        // The last block may be short, but not shorter than its header.
        if block.len() < HEADER * channels {
            break;
        }
        let word = |i: usize| i64::from(i16::from_le_bytes([block[i], block[i + 1]]));
        let voice = |c: usize| {
            Some(Voice {
                factors: *FACTORS.get(usize::from(block[c]))?,
                step: word(channels + 2 * c),
                last: word(3 * channels + 2 * c),
                before: word(5 * channels + 2 * c),
            })
        };
        let mut voices = (0..channels).map(voice).collect::<Option<Vec<_>>>()?;
        out.extend(voices.iter().map(|v| sample(v.before)));
        out.extend(voices.iter().map(|v| sample(v.last)));
        let nibbles = block[HEADER * channels..]
            .iter()
            .flat_map(|b| [b >> 4, b & 15]);
        for (i, nibble) in nibbles.enumerate() {
            out.push(voices[i % channels].next(nibble));
        }
    }
    Some(out)
}
