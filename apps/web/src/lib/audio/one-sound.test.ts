/// <reference types="bun" />

/**
 * One player and one volume for item sounds and Workshop sounds (#2018), on a
 * stand-in for the browser's Web Audio: the saved level is used, the slider
 * changes a sound that plays, and a second sound stops the first.
 */
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";

import {
	playClip,
	playerSnapshot,
	playerTime,
	playSound,
	seekSound,
	stopSound,
} from "./item-sound-player";
import {
	DEFAULT_SOUND_VOLUME,
	gainOf,
	saveSoundVolume,
} from "./item-sound-volume";

const RATE = 100;
/** Two seconds. */
const CLIP = { sampleRate: RATE, samples: new Float32Array(2 * RATE).fill(1) };

class FakeSource {
	buffer: { duration: number } | null = null;
	from = 0;
	loop = false;
	onended: (() => void) | null = null;
	running = false;
	connect() {
		// Nothing to hear in a test.
	}
	disconnect() {
		// Nothing to hear in a test.
	}
	start(_when: number, from: number) {
		this.from = from;
		this.running = true;
	}
	stop() {
		this.running = false;
	}
}

const sources: FakeSource[] = [];
const level = { value: 1 };
const clock = { now: 0 };

const fakeBuffer = (length: number, sampleRate: number) => {
	const data = new Float32Array(length);
	return {
		duration: length / sampleRate,
		getChannelData: () => data,
		numberOfChannels: 1,
	};
};

class FakeContext {
	destination = {};
	state = "running";
	get currentTime() {
		return clock.now;
	}
	createBuffer(_channels: number, length: number, sampleRate: number) {
		return fakeBuffer(length, sampleRate);
	}
	createBufferSource() {
		const source = new FakeSource();
		sources.push(source);
		return source;
	}
	createGain() {
		return {
			connect: () => undefined,
			gain: {
				setValueAtTime: (value: number) => {
					level.value = value;
				},
				set value(value: number) {
					level.value = value;
				},
			},
		};
	}
	decodeAudioData() {
		return Promise.resolve(fakeBuffer(3 * RATE, RATE));
	}
}

const scope = globalThis as unknown as { AudioContext?: unknown };
const realContext = scope.AudioContext;
const realFetch = globalThis.fetch;

beforeAll(() => {
	scope.AudioContext = FakeContext;
	globalThis.fetch = (() =>
		Promise.resolve(
			new Response(new Uint8Array(8))
		)) as unknown as typeof fetch;
});

beforeEach(() => {
	stopSound();
	sources.length = 0;
	clock.now = 0;
});

afterAll(() => {
	stopSound();
	saveSoundVolume(DEFAULT_SOUND_VOLUME);
	scope.AudioContext = realContext;
	globalThis.fetch = realFetch;
});

test("a Workshop sound plays at the saved level, and the slider changes it while it plays", async () => {
	saveSoundVolume({ level: 40, muted: false });
	await playClip("clip:a", CLIP);
	expect(sources[0]?.running).toBe(true);
	expect(level.value).toBe(gainOf({ level: 40, muted: false }));

	saveSoundVolume({ level: 80, muted: false });
	expect(level.value).toBe(gainOf({ level: 80, muted: false }));
	saveSoundVolume({ level: 80, muted: true });
	expect(level.value).toBe(0);
	// The same sound still plays, and its samples are untouched.
	expect(sources).toHaveLength(1);
	expect(sources[0]?.running).toBe(true);
	expect(CLIP.samples.every((sample) => sample === 1)).toBe(true);
});

test("a second Workshop sound stops the first", async () => {
	await playClip("clip:a", CLIP);
	await playClip("clip:b", CLIP);
	expect(sources.map((source) => source.running)).toEqual([false, true]);
	expect(playerSnapshot().playing).toBe("clip:b");
	// The first player closing leaves the second one alone.
	stopSound("clip:a");
	expect(playerSnapshot().playing).toBe("clip:b");
	stopSound("clip:b");
	expect(playerSnapshot().playing).toBeNull();
});

test("an item sound and a Workshop sound stop each other", async () => {
	await playClip("clip:a", CLIP);
	await playSound("/item-sounds/one-sound-test.mp3");
	expect(sources.map((source) => source.running)).toEqual([false, true]);
	await playClip("clip:a", CLIP);
	expect(sources.map((source) => source.running)).toEqual([false, false, true]);
	expect(playerSnapshot().playing).toBe("clip:a");
});

test("a jump goes on from there, and a loop starts over", async () => {
	await playClip("clip:a", CLIP, { from: 0.5 });
	expect(sources[0]?.from).toBe(0.5);
	seekSound(1.5);
	expect(sources.map((source) => source.running)).toEqual([false, true]);
	expect(sources[1]?.from).toBe(1.5);
	expect(playerTime()).toBe(1.5);

	await playClip("clip:a", CLIP, { loop: true });
	clock.now = 2.5;
	expect(playerTime()).toBe(0.5);
	seekSound(1);
	expect(sources.at(-1)?.loop).toBe(true);
});
