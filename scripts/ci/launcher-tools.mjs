// The TF2 tools of the released Titan Launcher (#844), with the live site: a
// hit sound and a kill sound from GameBanana, TF2's settings and the price of
// a key. Checks the files the launcher writes and that a player's own
// autoexec.cfg stays as it is. Leaves the field of view changed: with `join`
// too, Play then starts TF2 with the launcher's settings file. Runs after
// launcher-shots.mjs in the open launcher, on a throwaway machine
// (.github/workflows/launcher-shots.yml).
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import {
	both,
	button,
	expect,
	invoke,
	main,
	open,
	prove,
	shoot,
	sleep,
	WAIT_MS,
} from "./launcher-page.mjs";

const CUSTOM = process.env.TF_CUSTOM;
const CFG = `${CUSTOM}\\..\\cfg`;
const SOUNDS = "downloads/sounds";
const SETTINGS = "downloads/game-settings";
const AUTOEXEC = '// my own settings\r\nfps_max "300"\r\n';
/** Some downloads hold only MP3 files, which TF2 can't play. */
const TRIES = 6;
const DIGIT = /\d/u;
const KINDS = [
	{ file: "hitsound.wav", folder: "0-titan-hitsound", kind: "hit" },
	{ file: "killsound.wav", folder: "0-titan-killsound", kind: "kill" },
];

const settingsFile = () => readFile(`${CFG}\\titan-launcher.cfg`, "utf8");
const setting = async (id) =>
	(await invoke("get_game_settings")).settings.find((one) => one.id === id);

async function until(what, holds) {
	const end = Date.now() + 15_000;
	while (!(await holds())) {
		if (Date.now() > end) {
			throw new Error(`not so: ${what}`);
		}
		await sleep(250);
	}
	console.log(`::notice::${what}`);
}

/** Presses Use on the first sounds of the list until TF2 can play one. */
async function putInUse({ file, folder, kind }) {
	const { sounds } = await invoke("gamebanana_sounds", {
		kind,
		page: 1,
		sort: "popular",
	});
	const question = main.getByRole("alertdialog");
	for (const sound of sounds.slice(0, TRIES)) {
		await button(`Use as ${kind} sound: ${sound.name}`).click();
		const used = main.getByText(`${sound.name} is your ${kind} sound now.`);
		const refused = main.getByText("This download holds only");
		await used.or(question).or(refused).first().waitFor({ timeout: WAIT_MS });
		if (await question.isVisible()) {
			await shoot(`tools-sounds-${kind}-pick-dark`);
			await question
				.getByRole("button", { exact: true, name: `Use as ${kind} sound` })
				.click();
			await used.waitFor({ timeout: WAIT_MS });
		}
		if (await used.isVisible()) {
			const wav = await readFile(`${CUSTOM}\\${folder}\\sound\\ui\\${file}`);
			expect(
				wav.toString("latin1", 0, 4) === "RIFF" && wav.readUInt16LE(20) === 1,
				`one click made "${sound.name}" by ${sound.author} the ${kind} sound: ${file}, ${wav.readUInt32LE(24)} Hz, ${wav.length} bytes`
			);
			return;
		}
		console.log(`"${sound.name}" is one TF2 can't play; the next one`);
		// Loaded anew, so its message is not taken for the next one's.
		await open(SOUNDS, "dark");
	}
	throw new Error(`none of the first ${TRIES} ${kind} sounds could be used`);
}

/** Its name says "Remove" while another folder brings a sound of its own. */
const ownAgain = (kind) =>
	main.getByRole("main").getByRole("button", {
		name: new RegExp(`^(?:Back to TF2's own|Remove your) ${kind} sound$`, "u"),
	});

async function soundPages() {
	const row = main.getByRole("main").getByRole("listitem").first();
	await both(SOUNDS, "tools-sounds", () => row);
	const [first] = (
		await invoke("gamebanana_sounds", { kind: "hit", page: 1, sort: "popular" })
	).sounds;
	await button(`Listen to ${first.name}`).click();
	const plays = await button(`Stop ${first.name}`)
		.waitFor({ timeout: 20_000 })
		.then(() => true)
		.catch(() => false);
	console.log(
		`::notice::Listen ${plays ? "plays" : "did not play here, on a machine without speakers,"} "${first.name}"`
	);
	for (const one of KINDS) {
		await button(one.kind === "hit" ? "Hit sounds" : "Kill sounds").click();
		await row.waitFor({ timeout: WAIT_MS });
		await putInUse(one);
	}
	await both(SOUNDS, "tools-sounds-in-use", () => ownAgain("kill"));
	for (const { folder, kind } of KINDS) {
		await ownAgain(kind).click();
		await until(
			`one click goes back to TF2's own ${kind} sound`,
			async () => !(await readdir(CUSTOM)).includes(folder)
		);
	}
}

async function settings() {
	await mkdir(CFG, { recursive: true });
	await writeFile(`${CFG}\\autoexec.cfg`, AUTOEXEC);
	const numbers = main.getByRole("switch", {
		exact: true,
		name: "Damage numbers",
	});
	await both(SETTINGS, "tools-settings", () => numbers);
	await main.getByText("Your autoexec.cfg sets this too.").first().waitFor();
	const fov = main.getByRole("slider", { name: "Field of view (FOV)" });
	const before = {
		fov: (await setting("fov")).value,
		numbers: (await setting("damageNumbers")).value,
	};

	await numbers.click();
	await fov.focus();
	await main.keyboard.press("Home");
	await main.getByRole("combobox", { name: "Frame limit" }).click();
	await main.getByRole("option", { exact: true, name: "144 FPS" }).click();
	await until("a switch, a slider and a list are saved at once", async () => {
		const text = await settingsFile().catch(() => "");
		return ["hud_combattext", "fov_desired", 'fps_max "144"'].every((part) =>
			text.includes(part)
		);
	});
	console.log(await settingsFile());
	await both(SETTINGS, "tools-settings-changed", () =>
		main.getByRole("button", { name: "Damage numbers: undo" })
	);

	await main.getByRole("button", { name: "Damage numbers: undo" }).click();
	await until(
		"one click undoes one setting",
		async () => (await setting("damageNumbers")).value === before.numbers
	);
	await main.getByRole("button", { exact: true, name: "Undo all" }).click();
	await until("Undo all puts every setting back", async () => {
		const all = (await invoke("get_game_settings")).settings;
		return (
			all.every((one) => !one.changed) &&
			all.find((one) => one.id === "fov").value === before.fov
		);
	});
	expect(
		(await readFile(`${CFG}\\autoexec.cfg`, "utf8")) === AUTOEXEC,
		"the player's autoexec.cfg was not touched"
	);
	await fov.focus();
	await main.keyboard.press("Home");
	await until(
		"the field of view stays changed for the next start of TF2",
		async () => (await setting("fov")).changed
	);
}

/** titan.tf may have no price for a while: the card says so, and so does this. */
async function keyPrice() {
	const card = main.getByTestId("key-price");
	const none = card.getByText("Too few listings right now");
	for (const theme of ["light", "dark"]) {
		await open("downloads", theme);
		await card
			.getByText("refined")
			.or(none)
			.first()
			.waitFor({ timeout: WAIT_MS });
		await card.scrollIntoViewIfNeeded();
		await shoot(`tools-downloads-${theme}`);
	}
	const text = (await card.innerText()).replace(/\s+/gu, " ");
	if (await none.isVisible()) {
		console.log(`::warning::titan.tf has no key price now: ${text}`);
		return;
	}
	expect(DIGIT.test(text), `the price of a key: ${text}`);
}

await prove("tools", async () => {
	await keyPrice();
	await soundPages();
	await settings();
});
