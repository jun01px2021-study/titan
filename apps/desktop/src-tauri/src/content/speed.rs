//! The download speed people see, over the last few seconds. Nothing is
//! measured while TF2 runs (#1928).

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use crate::steam::running::Running;

/// The speed is what came in over this long.
const WINDOW: Duration = Duration::from_secs(5);
/// Nothing is said about a shorter time, and the speed changes this often:
/// a first burst is no speed, and nobody can read five numbers a second.
const STEADY: Duration = Duration::from_secs(1);
/// How often Steam's note about TF2 is read again.
const LOOK: Duration = Duration::from_secs(2);

/// Turns a count of downloaded bytes into bytes per second.
pub struct Meter {
    running: Running,
    looked: Option<Instant>,
    playing: bool,
    /// The count at the last look.
    last: Option<u64>,
    /// What came in since the start. A count that falls (a file that starts
    /// over) takes nothing away.
    came: u64,
    samples: VecDeque<(Instant, u64)>,
    speed: u64,
    /// When `speed` was last worked out.
    told: Option<Instant>,
}

impl Meter {
    pub fn new(running: Running) -> Self {
        Self {
            running,
            looked: None,
            playing: false,
            last: None,
            came: 0,
            samples: VecDeque::new(),
            speed: 0,
            told: None,
        }
    }

    /// Bytes per second now that `fetched` bytes are here, 0 while it isn't
    /// known: in the first second, and for as long as TF2 runs.
    pub fn sample(&mut self, now: Instant, fetched: u64) -> u64 {
        if self.looked.is_none_or(|at| now.duration_since(at) >= LOOK) {
            self.looked = Some(now);
            self.playing = (self.running)() == Some(true);
        }
        self.came += fetched.saturating_sub(self.last.unwrap_or(fetched));
        self.last = Some(fetched);
        if self.playing {
            self.samples.clear();
            self.speed = 0;
            self.told = None;
            return 0;
        }
        self.samples.push_back((now, self.came));
        // The first sample is the newest one that is at least WINDOW old.
        while self
            .samples
            .get(1)
            .is_some_and(|(at, _)| now.duration_since(*at) >= WINDOW)
        {
            self.samples.pop_front();
        }
        if let Some((since, before)) = self.samples.front() {
            let took = now.duration_since(*since);
            let due = self.told.is_none_or(|at| now.duration_since(at) >= STEADY);
            if took >= STEADY && due {
                self.speed = per_second(self.came - before, took);
                self.told = Some(now);
            }
        }
        self.speed
    }
}

/// Bytes per second, 0 when no time has passed.
pub fn per_second(bytes: u64, took: Duration) -> u64 {
    let secs = took.as_secs_f64();
    if secs > 0.0 {
        (bytes as f64 / secs).round() as u64
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};

    use super::*;

    const TICK: Duration = Duration::from_millis(200);
    /// Ticks in a second.
    const SECOND: u32 = 5;

    fn closed() -> Option<bool> {
        Some(false)
    }

    #[test]
    fn a_first_burst_is_no_speed() {
        let start = Instant::now();
        let mut meter = Meter::new(closed);
        for i in 0..SECOND {
            assert_eq!(meter.sample(start + TICK * i, 500 + u64::from(i) * 200), 0, "tick {i}");
        }
        assert_eq!(meter.sample(start + TICK * SECOND, 1500), 1000);
    }

    #[test]
    fn the_speed_changes_once_a_second() {
        let start = Instant::now();
        let mut meter = Meter::new(closed);
        for i in 0..=SECOND {
            meter.sample(start + TICK * i, u64::from(i) * 200);
        }
        // Much more at once: shown with the next second, not at every tick.
        for i in SECOND + 1..SECOND * 2 {
            assert_eq!(meter.sample(start + TICK * i, 9000), 1000, "tick {i}");
        }
        assert_eq!(meter.sample(start + TICK * (SECOND * 2), 9000), 4500);
    }

    #[test]
    fn an_older_speed_is_forgotten() {
        let start = Instant::now();
        let mut meter = Meter::new(closed);
        let (mut fetched, mut speed) = (0, 0);
        for i in 0..SECOND * 10 {
            speed = meter.sample(start + TICK * i, fetched);
            fetched += if i < SECOND * 2 { 200 } else { 400 };
        }
        assert_eq!(speed, 2000);
        // Nothing comes in any more: the speed goes to 0.
        for i in SECOND * 10..SECOND * 17 {
            speed = meter.sample(start + TICK * i, fetched);
        }
        assert_eq!(speed, 0);
    }

    #[test]
    fn a_file_that_starts_over_keeps_the_speed() {
        let start = Instant::now();
        let mut meter = Meter::new(closed);
        for i in 0..=SECOND * 2 {
            meter.sample(start + TICK * i, u64::from(i) * 200);
        }
        // One tick lost of the fifteen, nothing more.
        let mut speed = 0;
        for i in 0..SECOND {
            speed = meter.sample(start + TICK * (SECOND * 2 + 1 + i), u64::from(i) * 200);
            assert!((900..=1000).contains(&speed), "{speed}");
        }
        assert_eq!(speed, 933);
    }

    #[test]
    fn nothing_is_measured_while_tf2_runs() {
        static PLAYING: AtomicBool = AtomicBool::new(false);
        let start = Instant::now();
        let mut meter = Meter::new(|| Some(PLAYING.load(Ordering::Relaxed)));
        let mut speed = 0;
        for i in 0..=SECOND {
            speed = meter.sample(start + TICK * i, u64::from(i) * 200);
        }
        assert_eq!(speed, 1000);

        PLAYING.store(true, Ordering::Relaxed);
        assert_eq!(meter.sample(start + LOOK, 2000), 0);
        assert_eq!(meter.sample(start + LOOK + TICK, 2200), 0);
        assert!(meter.samples.is_empty());

        // Closed again: a new start, without what came in while playing.
        PLAYING.store(false, Ordering::Relaxed);
        for i in 0..=SECOND {
            speed = meter.sample(start + LOOK * 2 + TICK * i, 90_000 + u64::from(i) * 200);
            assert_eq!(speed, if i < SECOND { 0 } else { 1000 }, "tick {i}");
        }
    }

    #[test]
    fn measures_where_steam_does_not_say() {
        let start = Instant::now();
        let mut meter = Meter::new(|| None);
        meter.sample(start, 0);
        assert_eq!(meter.sample(start + STEADY, 1000), 1000);
    }

    #[test]
    fn no_time_is_no_speed() {
        assert_eq!(per_second(100, Duration::ZERO), 0);
        assert_eq!(per_second(100, Duration::from_millis(500)), 200);
    }
}
