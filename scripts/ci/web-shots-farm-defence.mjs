// Farm defence (#1966) for the Web shots workflow, the set "farm-defence" of
// web-shots-fixtures.mjs: the fight on /arcade/farm/defence with nobody signed
// in, and a player in the page that plants by itself. Challenge 4 with this
// seed and these moves has every crop at every level, every robot, and a barn
// that took two hits. The page plays its own rules; only the clock is ours.
//
// `store:shots-farm=until=8&pace=0.1` before a `reload` sets how it is played:
//   until  waves held at full speed before the scene (0): then
//          `html[data-shots-farm=ready]` shows and the next wave waits
//   pace   how fast the clock runs from there (1). A browser with no graphics
//          card draws a few frames a second: film slowly, speed the film up.
//   beat   how much of the fight one drawn frame of the scene shows, in ms, in
//          place of `pace`: a film of it has no gaps, however slow the browser
//   rest   ms the page has to itself between two frames of the scene (0). With
//          no graphics card pictures and clicks wait for ever without it.
//   still  1: nothing more is planted in the scene
// The log has a line for every wave, and for every frame that took seconds.

import { moduleOf } from "./web-shots-signed-in.mjs";

const PATH = "/arcade/farm/defence";
const DAY = 4;
const SEED = 914;
const TILES = 8;

/** Crop, lane, tile; the same again raises its level. */
const PLAN = [
	["squash", 0, 0],
	["pumpkin", 3, 2],
	["vine", 3, 1],
	["peppers", 3, 0],
	["vine", 2, 0],
	["peppers", 4, 2],
	["squash", 2, 1],
	["vine", 4, 5],
	["squash", 2, 1],
	["squash", 2, 1],
	["squash", 1, 1],
	["cabbage", 1, 3],
	["cabbage", 1, 3],
	["peppers", 1, 2],
	["pumpkin", 3, 2],
	["cabbage", 4, 3],
	["squash", 1, 1],
	["squash", 0, 1],
	["pumpkin", 2, 5],
	["vine", 4, 5],
	["cabbage", 0, 3],
	["cabbage", 4, 3],
	["pumpkin", 2, 5],
	["vine", 4, 5],
	["pumpkin", 2, 4],
	["peppers", 3, 0],
	["squash", 1, 6],
	["cabbage", 4, 3],
	["pumpkin", 3, 2],
	["vine", 3, 1],
	["peppers", 3, 0],
	["peppers", 1, 2],
].map(([crop, lane, tile]) => ({ crop, tile: lane * TILES + tile }));

/** Runs in the page, before its own scripts. */
function playFarm(plan) {
	const asked = new URLSearchParams(localStorage.getItem("shots-farm") ?? "");
	const until = Number(asked.get("until") ?? 0);
	const pace = Number(asked.get("pace") ?? 1);
	const real = performance.now.bind(performance);
	const frame = window.requestAnimationFrame.bind(window);
	const later = window.setTimeout.bind(window);
	let from = real();
	let at = from;
	let rate = 1;
	const clock = () => at + (real() - from) * rate;
	const setRate = (next) => {
		at = clock();
		from = real();
		rate = next;
	};
	performance.now = clock;
	const beat = Number(asked.get("beat") ?? 0);
	const rest = Number(asked.get("rest") ?? 0);
	let phase = "before";
	let waiting = new Map();
	let drawing = waiting;
	let asks = 0;
	/** Draws all that waits for a frame, then lets the page rest. */
	const drawAll = () => {
		drawing = waiting;
		waiting = new Map();
		if (phase === "scene") {
			at += beat;
		}
		for (const draw of drawing.values()) {
			// One that throws does not hold the others.
			try {
				draw(clock());
			} catch (error) {
				reportError(error);
			}
		}
		later(() => frame(drawAll), phase === "scene" ? rest : 0);
	};
	frame(drawAll);
	window.requestAnimationFrame = (draw) => {
		asks += 1;
		waiting.set(asks, draw);
		return asks;
	};
	window.cancelAnimationFrame = (ask) => {
		waiting.delete(ask);
		drawing.delete(ask);
	};
	/** A line in the workflow's log, which has the page's errors. */
	const say = (text) =>
		later(() => {
			throw new Error(`farm: ${text}`);
		});
	new PerformanceObserver((list) => {
		for (const { duration, scripts, startTime } of list.getEntries()) {
			if (duration > 2000) {
				const [most] = [...scripts].sort((a, b) => b.duration - a.duration);
				const what = most
					? `${most.invoker} ${most.sourceFunctionName} ${most.sourceURL.split("/").at(-1)}:${most.sourceCharPosition} ${Math.round(most.duration)} ms`
					: "no script";
				say(
					`${phase}, a frame of ${Math.round(duration)} ms at ${Math.round(startTime)}: ${what}`
				);
			}
		}
	}).observe({ type: "long-animation-frame" });
	window.setTimeout = (run, ms = 0, ...args) =>
		later(run, ms >= 500 && rate > 0 ? ms / rate : ms, ...args);

	const one = (selector) => document.querySelector(selector);
	const labelOf = (tile) =>
		one(`.fd-tile[data-tile="${tile}"]`)?.getAttribute("aria-label") ?? "";
	const levelOf = (tile) =>
		Number(labelOf(tile).split(", level ")[1]?.[0] ?? 0);
	let done = 0;
	let sent = null;
	let nextMove = 0;

	/** Plants the next crop of the plan; false when there is no scrap for it. */
	const plant = () => {
		const move = plan[done];
		if (sent) {
			if (levelOf(sent.tile) >= sent.level) {
				done += 1;
				sent = null;
			}
			return true;
		}
		const tool = move && one(`.fd-tool input[value="${move.crop}"]`);
		if (!tool || tool.closest("label").hasAttribute("data-short")) {
			return false;
		}
		if (tool.checked) {
			sent = { level: levelOf(move.tile) + 1, tile: move.tile };
			one(`.fd-tile[data-tile="${move.tile}"]`).click();
		} else {
			tool.click();
		}
		return true;
	};

	const showField = (on) => {
		const canvas = one(".fd-canvas");
		if (canvas) {
			canvas.style.display = on ? "" : "none";
		}
	};

	/** One frame at full speed: a move, the next wave, or half a second. */
	const rush = () => {
		if (plant()) {
			return;
		}
		const start = one(".fd-button-main");
		if (!start.textContent.startsWith("Start wave")) {
			at += 500;
			return;
		}
		if (Number(one(".fd-hud dd").textContent) > until) {
			phase = "scene";
			showField(true);
			setRate(beat > 0 ? 0 : pace);
			say(`the scene opens at ${Math.round(real())}, ${done} moves done`);
			document.documentElement.dataset.shotsFarm = "ready";
		} else if (start.ariaDisabled === "true" || start.disabled) {
			at += 100;
		} else {
			say(`${start.textContent} at ${Math.round(real())}, ${done} moves done`);
			start.click();
		}
	};

	const step = () => {
		frame(step);
		const mode = one(".fd-field")?.dataset.field;
		if (!mode || mode === "loading") {
			return;
		}
		if (phase === "before") {
			phase = "rush";
			setRate(0);
			showField(until === 0);
		}
		if (phase === "rush") {
			rush();
		} else if (!asked.has("still") && clock() > nextMove) {
			plant();
			nextMove = clock() + (sent ? 50 : 1200);
		}
	};
	frame(step);
}

const GATE = '[\\"$\\",\\"section\\",null,{\\"aria-label\\":\\"Farm defence\\"';
/** The sign-in button in the page's data: its row, which names the scripts. */
const BUTTON = /\\"\$L(\w+)\\",null,\{\\"callbackURL\\":\\"\/arcade\/farm\/d/;
const NONCE = /nonce="([^"]+)"/;
const HEAD = /<head[^>]*>/;
const START = /^\/api\/farm\/defence\/runs$/;
const FINISH = /^\/api\/farm\/defence\/runs\/[\w-]+\/finish$/;

/** Where the list that opens at `from` ends. */
function endOf(text, from) {
	let open = 0;
	for (let i = from; i < text.length; i += 1) {
		if (text[i] === "[") {
			open += 1;
		} else if (text[i] === "]") {
			open -= 1;
			if (open === 0) {
				return i + 1;
			}
		}
	}
	return -1;
}

/** Shows the game where the page sends a visitor the sign-in, and its player. */
async function showGame(html) {
	const from = html.indexOf(GATE);
	const row = BUTTON.exec(html)?.[1];
	const scripts =
		row && new RegExp(`\\\\n${row}:I\\[\\d+,(\\[[^\\]]*\\]),`).exec(html);
	const id = await moduleOf(html, "DefenceGame");
	const to = endOf(html, from);
	if (from < 0 || to < 0 || !(scripts && id)) {
		throw new Error(`${PATH} has no DefenceGame to show`);
	}
	const game = `[\\"$\\",\\"$Lfd0\\",null,{\\"today\\":${DAY}}]`;
	const module = `\\nfd0:I[${id},${scripts[1]},\\"DefenceGame\\"]`;
	const page = `${html.slice(0, from)}${game}${html.slice(to)}`;
	const player = `<script nonce="${NONCE.exec(html)?.[1]}">(${playFarm})(${JSON.stringify(PLAN)})</script>`;
	return page
		.replace(scripts[0], () => `${module}${scripts[0]}`)
		.replace(HEAD, (head) => `${head}${player}`);
}

/** The set for one test player. */
export const farmDefence = (viewer) => () => ({
	pages: [showGame],
	reads: {
		"/api/core/viewer": () => viewer,
		"/api/farm/defence/leaderboard": (live) => ({
			...live,
			day: DAY,
			today: { me: null, rows: [] },
		}),
	},
	writes: [
		{
			// The log keeps what the server would play again.
			answer: (_match, run) => {
				console.log(`the run's moves: ${JSON.stringify(run)}`);
				return { error: "test data" };
			},
			method: "POST",
			path: FINISH,
			status: 503,
		},
		{
			answer: () => ({
				day: DAY,
				id: "test-run",
				mode: "daily",
				seed: SEED,
				startedAt: new Date().toISOString(),
			}),
			method: "POST",
			path: START,
		},
	],
});
