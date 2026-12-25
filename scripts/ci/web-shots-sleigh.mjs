// Smissmas Sleigh Run (#2046) for the Web shots workflow, the set "sleigh" of
// web-shots-fixtures.mjs: a visitor on /arcade/sleigh whose free run is always
// on the same route, and a player in the page that flies it to the tree with
// the mouse. The game, its rules and its clock are the page's own; nothing is
// signed in and nothing is sent. Press "Random route" to start it.
// `html[data-shots-sleigh]` is `flying`, then `over`.

const SEED = 293;

/** Changes of course: ticks since the last one, then across and up, in tenths
 * of a metre. Late by a tenth of a second they fly the same route. */
const STEERS = [
	"0,0,32 174,-27,32 75,-56,32 75,-11,32 75,12,32 72,-11,32 54,-1,25",
	"21,6,32 72,51,32 75,8,32 72,28,32 54,12,53 21,-4,32 99,19,32 51,8,42",
	"21,36,32 72,-7,32 72,-48,32 75,-8,32 72,-43,60 12,-43,32 60,3,32",
	"51,-35,26 21,3,32 9,-30,32 42,14,50 24,-30,32 6,-60,32 57,-60,66",
	"6,-18,66 3,-18,32 69,-60,32 96,-15,32 72,-59,60 12,-59,32 39,-40,30",
	"21,-31,32 69,3,32 48,3,66 15,3,18 9,42,18 3,42,32 66,12,32 51,13,52",
	"24,40,32 54,7,60 3,7,32 36,39,27 24,54,32 33,22,32 48,41,65 18,41,32",
	"63,19,32 69,60,32 69,52,32 15,35,32 36,35,31 24,14,32 45,4,40 24,-6,32",
	"90,46,32 69,38,32 12,4,32 54,39,32 69,31,32 15,17,32 36,18,47 24,46,32",
	"63,-12,32 69,32,32 93,-10,32 48,7,43 24,-63,32 63,-55,32 12,-46,32",
	"18,-46,65 18,-48,65 12,-48,42 12,6,32 60,41,32 69,33,32 12,-14,32",
	"78,36,32 66,-16,32 9,-16,60 3,-16,32 57,-48,32 48,-44,37 24,1,32",
	"42,-8,37 24,-35,32 30,-62,32 63,-26,32 36,-26,66 9,-47,66 6,-47,18",
	"12,-47,32 27,-27,60 24,-27,32 27,-17,38 24,-45,32 39,-45,66 15,-45,18",
	"3,-21,18 9,-21,32 57,36,32 66,-21,32 48,14,51 24,24,32 54,53,32 48,42,34",
	"24,4,32 57,-61,32 60,-61,66 3,-45,66 9,-45,32 81,4,32 63,58,32 51,58,66",
	"12,32,66 3,32,18 6,32,32 39,27,27 24,56,32 39,56,50 24,-10,32 54,-59,32",
	"60,-15,60 18,-15,32 60,-15,65 12,-50,32 60,20,32 48,-8,38 24,2,32",
	"51,-35,32 63,-58,32 60,-10,60 15,-10,32 33,-5,37 21,-10,32 9,-10,65",
	"3,59,32 33,-7,32 36,41,36 24,11,32 15,11,66 9,-49,66 6,-49,18 9,-49,32",
	"27,31,32 3,-41,32 21,1,32 9,1,66 6,50,32 72,50,65 3,-13,32 9,-13,60",
	"3,-13,32 48,41,32 45,33,35 24,41,32 15,5,32 45,-1,42 24,0,32 105,0,24",
	"18,26,29 18,46,33 18,54,38 21,46,42 18,26,47 18,0,24 18,-26,29 21,-46,33",
	"18,-54,38 18,-46,42 18,-26,47 21,0,24 24,0,32",
].join(" ");

/** Ticks since the last throw; 1 is coal, 0 a present. */
const THROWS = [
	"173,0 74,0 75,0 74,0 74,0 73,0 74,0 74,0 73,0 73,0 73,0 26,0 72,1 73,0",
	"73,1 73,0 72,0 72,0 216,0 72,0 72,1 25,1 71,0 71,1 71,1 71,0 71,0 71,0",
	"39,0 17,0 49,1 48,1 48,0 80,0 70,0 69,0 70,0 69,0 69,1 25,1 69,1 68,0",
	"69,0 68,0 69,1 68,1 67,0 26,0 67,1 68,0 67,0 67,0 67,1 67,0 25,0 66,0",
	"67,0 66,0 66,0 38,0 45,1 17,1 46,0 45,1 67,1 65,0 65,0 65,0 128,1 64,0",
	"64,0 64,0 64,0 25,0 63,0 63,1 63,0 63,0 62,0 62,0 63,0 25,0 61,0 124,0",
	"61,1 61,0 61,1 19,0 34,0 42,1 41,0 42,0 41,1 73,0 60,0 59,0 25,0 59,1",
].join(" ");

/** Runs in the page, before its own scripts. */
function flySleigh({ seed, steers, throws }) {
	const random = crypto.getRandomValues.bind(crypto);
	crypto.getRandomValues = (list) => {
		random(list);
		// Only a free run's route asks for a single number.
		if (list instanceof Uint32Array && list.length === 1) {
			list[0] = seed;
		}
		return list;
	};
	/** "wait,a,b wait,a,b" as [tick, a, b]. */
	const read = (text) => {
		let tick = 0;
		return text.split(" ").map((part) => {
			const [wait, ...rest] = part.split(",").map(Number);
			tick += wait;
			return [tick, ...rest];
		});
	};
	const plan = { steers: read(steers), throws: read(throws) };
	let last = 0;
	let played = 0;
	let steered = 0;
	let thrown = 0;
	let at = { x: 0, y: 32 };

	const send = (surface, type, button) => {
		const box = surface.getBoundingClientRect();
		// The way back from sleigh to mouse: spotAt in use-sleigh-controls.ts.
		const event = new PointerEvent(type, {
			bubbles: true,
			button,
			clientX: box.left + (at.x / 10 / 21 + 0.5) * box.width,
			clientY: box.top + ((7.4 - at.y / 10) / 8.4) * box.height,
			pointerType: "mouse",
		});
		surface.dispatchEvent(event);
	};

	const frame = (now) => {
		requestAnimationFrame(frame);
		const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0;
		last = now;
		const { screen } = document.querySelector(".sleigh-stage")?.dataset ?? {};
		const surface = document.querySelector(".sleigh-surface");
		if (screen === "over") {
			document.documentElement.dataset.shotsSleigh = "over";
		}
		if (!surface) {
			return;
		}
		document.documentElement.dataset.shotsSleigh = "flying";
		played += seconds * 60;
		while (plan.steers[steered]?.[0] <= played) {
			const [, x, y] = plan.steers[steered];
			at = { x, y };
			steered += 1;
			send(surface, "pointermove", -1);
		}
		while (plan.throws[thrown]?.[0] <= played) {
			send(surface, "pointerdown", plan.throws[thrown][1] ? 2 : 0);
			thrown += 1;
		}
	};
	requestAnimationFrame(frame);
}

export const sleigh = () => ({
	reads: {},
	setUp: (context) =>
		context.addInitScript(flySleigh, {
			seed: SEED,
			steers: STEERS,
			throws: THROWS,
		}),
	writes: [],
});
