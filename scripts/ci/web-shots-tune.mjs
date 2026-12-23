// The made-up tune the `tune:` step of web-shots.mjs gives a file field.
const TUNE_RATE = 22_050;
const TUNE_SECONDS = 40;
/** The notes of the tune, in Hz: A minor, up and down. */
const TUNE_NOTES = [220, 261.63, 329.63, 440, 329.63, 261.63];

/** A quiet verse and a loud middle, as a mono 16 bit WAV: nobody's song. */
export function testTune() {
	const count = TUNE_RATE * TUNE_SECONDS;
	const wav = Buffer.alloc(44 + count * 2);
	wav.write("RIFF", 0);
	wav.writeUInt32LE(36 + count * 2, 4);
	wav.write("WAVEfmt ", 8);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20);
	wav.writeUInt16LE(1, 22);
	wav.writeUInt32LE(TUNE_RATE, 24);
	wav.writeUInt32LE(TUNE_RATE * 2, 28);
	wav.writeUInt16LE(2, 32);
	wav.writeUInt16LE(16, 34);
	wav.write("data", 36);
	wav.writeUInt32LE(count * 2, 40);
	for (let i = 0; i < count; i += 1) {
		const at = i / TUNE_RATE;
		const beat = (at * 4) % 1;
		const note = TUNE_NOTES[Math.floor(at * 4) % TUNE_NOTES.length];
		const loud = at > 10 && at < 30 ? 0.7 : 0.25;
		const wave = Math.sin(2 * Math.PI * note * at) * Math.exp(-3 * beat);
		wav.writeInt16LE(Math.round(wave * loud * 32_767), 44 + i * 2);
	}
	return wav;
}
