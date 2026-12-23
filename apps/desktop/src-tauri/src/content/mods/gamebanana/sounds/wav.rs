//! WAV files from players into the one kind TF2 surely plays: plain 16-bit
//! PCM, mono or stereo, at 11025, 22050 or 44100 samples a second.
//!
//! TF2's wiki asks for exactly that for `hitsound.wav`
//! (<https://wiki.teamfortress.com/wiki/Hitsound>). Files on GameBanana come
//! with other rates, 24 bits, floats and loop marks; those are converted here
//! instead of failing silently in the game. A file that already fits keeps
//! its samples as they are and only loses its extra chunks, such as the loop
//! marks that would make a hit sound play for ever.

use std::fmt;
use std::path::Path;

use super::adpcm;
use crate::content::mods::gamebanana::refused;
use crate::error::AppResult;

/// What TF2 plays without a change.
const RATES: [u32; 3] = [11_025, 22_050, 44_100];
const BEST_RATE: u32 = 44_100;
/// Longer than any hit or kill sound.
pub const MAX_SECONDS: usize = 30;
/// Room for 30 seconds in the largest kind there is.
pub const MAX_FILE: u64 = 64 * 1024 * 1024;
const MAX_CHANNELS: usize = 8;
/// Of the filter that changes the rate, on each side.
const LOBES: f64 = 16.0;

const PCM: u16 = 1;
const ADPCM: u16 = 2;
const FLOAT: u16 = 3;
const EXTENSIBLE: u16 = 0xFFFE;

/// Why a file can't be used, in words that fit after "this file".
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Problem {
    NotWav,
    Compressed,
    Damaged,
    Empty,
    TooLong,
}

impl fmt::Display for Problem {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotWav => f.write_str("is not a real WAV file"),
            Self::Compressed => f.write_str("is a compressed WAV that TF2 may not play"),
            Self::Damaged => f.write_str("is damaged"),
            Self::Empty => f.write_str("holds no sound"),
            Self::TooLong => write!(f, "is longer than {MAX_SECONDS} seconds"),
        }
    }
}

/// A sound that TF2 plays.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Sound {
    pub rate: u32,
    pub channels: u16,
    /// The channels take turns.
    pub samples: Vec<i16>,
}

struct Format {
    tag: u16,
    channels: usize,
    rate: u32,
    /// Bytes of one sample of every channel; for ADPCM, of a block.
    block: usize,
}

fn u16_at(bytes: &[u8], at: usize) -> Option<u16> {
    Some(u16::from_le_bytes(bytes.get(at..at + 2)?.try_into().ok()?))
}

fn u32_at(bytes: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?))
}

fn format(chunk: &[u8]) -> Option<Format> {
    let tag = match u16_at(chunk, 0)? {
        // The real one is in front of the longer header's identifier.
        EXTENSIBLE => u16_at(chunk, 24)?,
        tag => tag,
    };
    let format = Format {
        tag,
        channels: usize::from(u16_at(chunk, 2)?),
        rate: u32_at(chunk, 4)?,
        block: usize::from(u16_at(chunk, 12)?),
    };
    let sane = (1..=MAX_CHANNELS).contains(&format.channels)
        && (1000..=384_000).contains(&format.rate)
        && format.block > 0;
    sane.then_some(format)
}

/// The `fmt ` and `data` chunks.
fn chunks(bytes: &[u8]) -> Result<(Format, &[u8]), Problem> {
    let wave = bytes.get(8..12).is_some_and(|name| name == b"WAVE");
    if !bytes.starts_with(b"RIFF") || !wave {
        return Err(Problem::NotWav);
    }
    let (mut at, mut found) = (12, None);
    while let (Some(name), Some(size)) = (bytes.get(at..at + 4), u32_at(bytes, at + 4)) {
        let start = at + 8;
        // Some programs leave the size open or count too much.
        let end = start.saturating_add(size as usize).min(bytes.len());
        let chunk = &bytes[start..end];
        match (name, found.take()) {
            (b"fmt ", _) => found = Some(format(chunk).ok_or(Problem::Damaged)?),
            (b"data", Some(format)) => return Ok((format, chunk)),
            (_, before) => found = before,
        }
        at = end + (end - start) % 2;
    }
    Err(Problem::Damaged)
}

/// Every whole sample as -1 to 1.
fn decode(format: &Format, data: &[u8]) -> Result<Vec<f32>, Problem> {
    let width = format.block / format.channels;
    let samples = data.chunks_exact(width.max(1));
    let decoded: Vec<f32> = match (format.tag, width) {
        (ADPCM, _) => {
            return adpcm::decode(data, format.block, format.channels).ok_or(Problem::Damaged)
        }
        (PCM, 1) => samples.map(|s| (f32::from(s[0]) - 128.0) / 128.0).collect(),
        (PCM, 2) => samples
            .map(|s| f32::from(i16::from_le_bytes([s[0], s[1]])) / 32768.0)
            .collect(),
        (PCM, 3) => samples
            .map(|s| i32::from_le_bytes([0, s[0], s[1], s[2]]) as f32 / 2_147_483_648.0)
            .collect(),
        (PCM, 4) => samples
            .map(|s| i32::from_le_bytes([s[0], s[1], s[2], s[3]]) as f32 / 2_147_483_648.0)
            .collect(),
        (FLOAT, 4) => samples
            .map(|s| f32::from_le_bytes([s[0], s[1], s[2], s[3]]))
            .collect(),
        (FLOAT, 8) => samples
            .map(|s| f64::from_le_bytes([s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]]) as f32)
            .collect(),
        (PCM | FLOAT, _) => return Err(Problem::Damaged),
        _ => return Err(Problem::Compressed),
    };
    Ok(decoded)
}

/// More than two channels become one.
fn mix(samples: Vec<f32>, channels: usize) -> (Vec<f32>, usize) {
    if channels <= 2 {
        return (samples, channels);
    }
    let mixed = samples
        .chunks_exact(channels)
        .map(|frame| frame.iter().sum::<f32>() / channels as f32)
        .collect();
    (mixed, 1)
}

/// Changes the rate with a windowed sinc, so nothing above the new rate's
/// limit comes back as noise.
fn resample(input: &[f32], channels: usize, from: u32, to: u32) -> Vec<f32> {
    use std::f64::consts::PI;
    let step = f64::from(from) / f64::from(to);
    let cutoff = (1.0 / step).min(1.0);
    let half = LOBES / cutoff;
    let frames = input.len() / channels;
    let count = ((frames as f64 / step).round() as usize).max(1);
    let mut out = Vec::with_capacity(count * channels);
    for i in 0..count {
        let at = i as f64 * step;
        let first = (at - half).ceil().max(0.0) as usize;
        let last = ((at + half) as usize).min(frames - 1);
        let mut sums = vec![0.0_f64; channels];
        let mut weights = 0.0;
        let near = input[first * channels..(last + 1) * channels].chunks_exact(channels);
        for (i, samples) in near.enumerate() {
            let x = (first + i) as f64 - at;
            let turn = PI * x * cutoff;
            let sinc = if turn.abs() < 1e-9 {
                1.0
            } else {
                turn.sin() / turn
            };
            let weight = sinc * (0.5 + 0.5 * (PI * x / half).cos());
            weights += weight;
            for (sum, sample) in sums.iter_mut().zip(samples) {
                *sum += weight * f64::from(*sample);
            }
        }
        out.extend(sums.iter().map(|sum| (sum / weights) as f32));
    }
    out
}

/// Reads any WAV file as one that TF2 plays.
pub fn read(bytes: &[u8]) -> Result<Sound, Problem> {
    let (format, data) = chunks(bytes)?;
    let (samples, channels) = mix(decode(&format, data)?, format.channels);
    let frames = samples.len() / channels;
    if frames == 0 {
        return Err(Problem::Empty);
    }
    if frames > MAX_SECONDS * format.rate as usize {
        return Err(Problem::TooLong);
    }
    let samples = &samples[..frames * channels];
    let (rate, samples) = if RATES.contains(&format.rate) {
        (format.rate, samples.to_vec())
    } else {
        (
            BEST_RATE,
            resample(samples, channels, format.rate, BEST_RATE),
        )
    };
    Ok(Sound {
        rate,
        channels: channels as u16,
        // Louder than full stays at full.
        samples: samples
            .iter()
            .map(|s| (s * 32768.0).round() as i16)
            .collect(),
    })
}

impl Sound {
    pub fn seconds(&self) -> f64 {
        self.samples.len() as f64 / f64::from(self.channels) / f64::from(self.rate)
    }

    /// A WAV file with nothing but the sound.
    pub fn to_file(&self) -> Vec<u8> {
        let size = (self.samples.len() * 2) as u32;
        let block = self.channels * 2;
        let mut out = Vec::with_capacity(44 + self.samples.len() * 2);
        out.extend_from_slice(b"RIFF");
        out.extend_from_slice(&(36 + size).to_le_bytes());
        out.extend_from_slice(b"WAVEfmt ");
        out.extend_from_slice(&16_u32.to_le_bytes());
        out.extend_from_slice(&PCM.to_le_bytes());
        out.extend_from_slice(&self.channels.to_le_bytes());
        out.extend_from_slice(&self.rate.to_le_bytes());
        out.extend_from_slice(&(self.rate * u32::from(block)).to_le_bytes());
        out.extend_from_slice(&block.to_le_bytes());
        out.extend_from_slice(&16_u16.to_le_bytes());
        out.extend_from_slice(b"data");
        out.extend_from_slice(&size.to_le_bytes());
        for sample in &self.samples {
            out.extend_from_slice(&sample.to_le_bytes());
        }
        out
    }
}

/// The file at `path`, ready to play.
pub fn load(path: &Path) -> AppResult<Vec<u8>> {
    if std::fs::metadata(path)?.len() > MAX_FILE {
        return Err(refused(
            "MOD_TOO_LARGE",
            "This file is too large to play here.",
        ));
    }
    read(&std::fs::read(path)?)
        .map(|sound| sound.to_file())
        .map_err(|problem| refused("MOD_UNUSABLE", format!("This file {problem}.")))
}
