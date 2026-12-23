//! WAV files made here, byte by byte.

use super::adpcm;
use super::wav::{read, Problem, Sound, MAX_SECONDS};

const PCM: u16 = 1;
const FLOAT: u16 = 3;

/// A WAV file with `extra` chunks in front of the sound.
pub fn file(tag: u16, channels: u16, rate: u32, bits: u16, extra: &[u8], data: &[u8]) -> Vec<u8> {
    let block = channels * bits / 8;
    let mut out = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
    out.extend(16_u32.to_le_bytes());
    out.extend(tag.to_le_bytes());
    out.extend(channels.to_le_bytes());
    out.extend(rate.to_le_bytes());
    out.extend((rate * u32::from(block)).to_le_bytes());
    out.extend(block.to_le_bytes());
    out.extend(bits.to_le_bytes());
    out.extend(extra);
    out.extend(b"data");
    out.extend((data.len() as u32).to_le_bytes());
    out.extend(data);
    out
}

pub fn pcm16(channels: u16, rate: u32, samples: &[i16]) -> Vec<u8> {
    let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
    file(PCM, channels, rate, 16, &[], &data)
}

fn sine(rate: u32, hertz: f64, count: u32) -> Vec<i16> {
    let turn = std::f64::consts::TAU * hertz / f64::from(rate);
    (0..count)
        .map(|i| ((f64::from(i) * turn).sin() * 16000.0).round() as i16)
        .collect()
}

#[test]
fn a_file_that_fits_keeps_every_sample_and_loses_its_loop_marks() {
    let samples = [0, 1, -1, i16::MAX, i16::MIN, 1234];
    let data: Vec<u8> = samples.iter().flat_map(|s| s.to_le_bytes()).collect();
    // An odd size is followed by a filler byte.
    let extra = b"cue \x03\0\0\0abc\0LIST\x02\0\0\0hi";
    for rate in [11_025, 22_050, 44_100] {
        let sound = read(&file(PCM, 2, rate, 16, extra, &data)).expect("read");
        assert_eq!((sound.rate, sound.channels), (rate, 2));
        assert_eq!(sound.samples, samples);
        assert_eq!(
            sound.to_file().len(),
            44 + data.len(),
            "nothing but the sound"
        );
        assert_eq!(read(&sound.to_file()), Ok(sound));
    }
}

#[test]
fn other_kinds_of_samples_become_16_bit() {
    let mono = |tag, bits, data: &[u8]| {
        read(&file(tag, 1, 44_100, bits, &[], data)).map(|sound| sound.samples)
    };
    assert_eq!(mono(PCM, 8, &[128, 0, 192]), Ok(vec![0, i16::MIN, 16384]));
    assert_eq!(
        mono(PCM, 24, &[0, 0, 0x40, 0, 0, 0x80]),
        Ok(vec![16384, i16::MIN])
    );
    assert_eq!(
        mono(PCM, 32, &0x4000_0000_i32.to_le_bytes()),
        Ok(vec![16384])
    );
    let floats: Vec<u8> = [0.5_f32, -1.0, 3.0]
        .iter()
        .flat_map(|s| s.to_le_bytes())
        .collect();
    // Louder than full stays at full.
    assert_eq!(
        mono(FLOAT, 32, &floats),
        Ok(vec![16384, i16::MIN, i16::MAX])
    );
    assert_eq!(mono(FLOAT, 64, &(-0.5_f64).to_le_bytes()), Ok(vec![-16384]));
}

#[test]
fn the_longer_header_says_what_is_really_in_it() {
    let mut wav = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
    wav.extend(40_u32.to_le_bytes());
    wav.extend(0xFFFE_u16.to_le_bytes());
    wav.extend(1_u16.to_le_bytes());
    wav.extend(44_100_u32.to_le_bytes());
    wav.extend(88_200_u32.to_le_bytes());
    wav.extend([2, 0, 16, 0, 22, 0, 16, 0, 4, 0, 0, 0]);
    wav.extend(PCM.to_le_bytes());
    wav.extend([0; 14]);
    // The size of the sound counts too much: the file ends first.
    wav.extend(b"data\xff\xff\xff\xff\x05\0\x06\0");
    assert_eq!(read(&wav).map(|sound| sound.samples), Ok(vec![5, 6]));
}

#[test]
fn another_rate_becomes_44100_and_sounds_the_same() {
    let sound = read(&pcm16(1, 48_000, &sine(48_000, 440.0, 4800))).expect("read");
    assert_eq!((sound.rate, sound.samples.len()), (44_100, 4410));
    assert!((sound.seconds() - 0.1).abs() < 0.001);
    let expected = sine(44_100, 440.0, 4410);
    // The ends have fewer neighbours to go by.
    let pairs = sound.samples.iter().zip(&expected);
    for (i, (&is, &should)) in pairs.enumerate().skip(50).take(4310) {
        let off = i32::from(is) - i32::from(should);
        assert!(off.abs() < 100, "sample {i} is off by {off}");
    }
    // Both channels stay apart.
    let sides: Vec<i16> = std::iter::repeat_n([8000, -8000], 500).flatten().collect();
    let sound = read(&pcm16(2, 32_000, &sides)).expect("read");
    assert_eq!(sound.channels, 2);
    assert!(sound.samples.chunks(2).all(|s| s == [8000, -8000]));
}

#[test]
fn surround_becomes_one_channel() {
    let sound = read(&pcm16(4, 44_100, &[100, 200, 300, 400, 0, 0, 0, 4000])).expect("read");
    assert_eq!((sound.channels, sound.samples), (1, vec![250, 1000]));
}

#[test]
fn microsoft_adpcm_is_unpacked() {
    // Predictor 0 with a step of 16: each half byte adds 16 times itself.
    let block = [0, 16, 0, 100, 0, 50, 0, 0x1F, 0x00];
    let sound = adpcm::decode(&block, block.len(), 1).expect("decode");
    let samples: Vec<i32> = sound.iter().map(|s| (s * 32768.0) as i32).collect();
    assert_eq!(samples, [50, 100, 116, 100, 100, 100]);
    assert_eq!(
        adpcm::decode(&[9; 9], 9, 1),
        None,
        "there is no predictor 9"
    );
    assert_eq!(adpcm::decode(&block, 0, 1), None);
    assert_eq!(adpcm::decode(&block, 5, 1), None);
}

#[test]
fn what_tf2_cannot_play_has_a_reason() {
    assert_eq!(
        read(b"ID3\x04 an mp3 with the wrong name"),
        Err(Problem::NotWav)
    );
    assert_eq!(read(b""), Err(Problem::NotWav));
    assert_eq!(read(b"RIFF\0\0\0\0WAVE"), Err(Problem::Damaged));
    assert_eq!(read(&pcm16(1, 44_100, &[])), Err(Problem::Empty));
    assert_eq!(read(&pcm16(0, 44_100, &[1])), Err(Problem::Damaged));
    assert_eq!(
        read(&file(0x55, 1, 44_100, 16, &[], &[0; 8])),
        Err(Problem::Compressed)
    );
    let long = vec![0_i16; 11_025 * MAX_SECONDS + 1];
    assert_eq!(read(&pcm16(1, 11_025, &long)), Err(Problem::TooLong));
    assert_eq!(Problem::TooLong.to_string(), "is longer than 30 seconds");
}

#[test]
fn a_cut_off_file_never_stops_the_launcher() {
    let whole = pcm16(2, 48_000, &[1, 2, 3, 4, 5, 6]);
    for end in 0..whole.len() {
        let _ = read(&whole[..end]);
    }
    let _ = Sound {
        rate: 44_100,
        channels: 1,
        samples: Vec::new(),
    }
    .to_file();
}
