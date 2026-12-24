// The kinds of files GameBanana mods come as, in the released Titan Launcher
// (#684), with the live site: a 7z, a rar with two looks to pick from while
// another folder already has one of its files, and the 55 MB zip of mod 25900.
// Checks the files in tf/custom and removes them again. Runs after
// launcher-shots.mjs in the open launcher, on a throwaway machine
// (.github/workflows/launcher-shots.yml).
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import {
	button,
	expect,
	invoke,
	main,
	open,
	prove,
	shoot,
	WAIT_MS,
} from "./launcher-page.mjs";

const CUSTOM = process.env.TF_CUSTOM;
const SEVEN_ZIP = 195_498;
const LOOKS = 203_281;
const PORTRAITS = 25_900;
/** GameBanana sends some files at under 100 KB/s. */
const BIG_MS = 15 * 60_000;
const MINE = "my-pan";
const GAME_FILES = /^(?:materials|models)\//u;
/** The launcher's own note about the mod, in the mod's folder. */
const NOTE = ".gamebanana.json";
const GOLD = /Solid Gold/u;
const PAN = "materials/models/weapons/c_items/c_frying_pan.vmt";

const question = main.getByRole("alertdialog");

/** The mod's page, and Install pressed. */
async function start(id, theme = "dark") {
	const mod = await invoke("gamebanana_mod", { id });
	await open(`downloads/mods/${id}`, theme);
	await button("Install").click({ timeout: WAIT_MS });
	return mod;
}

async function done(id, mod, ms = WAIT_MS) {
	await main.getByText(`${mod.name} is installed.`).waitFor({ timeout: ms });
	const all = await readdir(`${CUSTOM}\\gamebanana-${id}`, {
		recursive: true,
		withFileTypes: true,
	});
	const files = all
		.filter((one) => one.isFile())
		.map((one) =>
			`${one.parentPath}\\${one.name}`
				.slice(`${CUSTOM}\\gamebanana-${id}\\`.length)
				.replaceAll("\\", "/")
		)
		.filter((file) => file !== NOTE);
	console.log(files.slice(0, 20).join("\n"));
	return files;
}

async function remove(id) {
	await button("Remove").click({ timeout: WAIT_MS });
	await question.getByRole("button", { name: "Remove" }).click();
	await button("Install").waitFor({ timeout: WAIT_MS });
	expect(
		!(await readdir(CUSTOM)).includes(`gamebanana-${id}`),
		"Remove deletes its files"
	);
}

async function sevenZip() {
	const mod = await start(SEVEN_ZIP);
	const files = await done(SEVEN_ZIP, mod);
	expect(
		files.some((file) => file.startsWith("models/")) &&
			files.every((file) => GAME_FILES.test(file)),
		`a 7z: "${mod.name}" by ${mod.author} put ${files.length} files into tf/custom`
	);
	await shoot("modfiles-7z-dark");
	await remove(SEVEN_ZIP);
}

async function looks() {
	const own = `${CUSTOM}\\${MINE}\\${PAN.replaceAll("/", "\\")}`;
	await mkdir(own.slice(0, own.lastIndexOf("\\")), { recursive: true });
	await writeFile(own, '"VertexLitGeneric" { }');
	const pick = async (theme) => {
		const mod = await start(LOOKS, theme);
		await question.getByText("Pick one").waitFor({ timeout: WAIT_MS });
		// The same files are named for the picked one only.
		await question.getByRole("radio", { name: GOLD }).check();
		await question
			.getByText(`${MINE} has 1 of the same files`)
			.waitFor({ timeout: WAIT_MS });
		await shoot(`modfiles-pick-${theme}`);
		return mod;
	};
	await pick("light");
	await question.getByRole("button", { name: "Cancel" }).click();
	await button("Install").waitFor({ timeout: WAIT_MS });
	expect(
		!(await readdir(CUSTOM)).includes(`gamebanana-${LOOKS}`),
		"Cancel at the question installs nothing"
	);
	const mod = await pick("dark");
	const names = await question.getByRole("radio").count();
	await question.getByRole("button", { name: "Install" }).click();
	const files = await done(LOOKS, mod);
	expect(
		names === 2 && files.filter((file) => file.endsWith(".vmt")).length === 1,
		`a rar with ${names} looks: "${mod.name}" by ${mod.author} asks which one, says that ${MINE} has the same file, and puts in only the picked one`
	);
	await remove(LOOKS);
	expect(
		(await readdir(CUSTOM)).includes(MINE),
		"the player's own folder is still there"
	);
	await rm(`${CUSTOM}\\${MINE}`, { recursive: true });
}

async function portraits() {
	const from = Date.now();
	const mod = await start(PORTRAITS);
	const asks = question.getByText("Pick one");
	const installed = main.getByText(`${mod.name} is installed.`);
	await asks.or(installed).first().waitFor({ timeout: BIG_MS });
	if (await asks.isVisible()) {
		// Install waits for a pick.
		await question.getByRole("radio").first().check();
		await shoot("modfiles-25900-pick-dark");
		await question.getByRole("button", { name: "Install" }).click();
	}
	const files = await done(PORTRAITS, mod);
	expect(
		files.length > 0,
		`mod ${PORTRAITS}: "${mod.name}" by ${mod.author} put ${files.length} files into tf/custom, ${Math.round((Date.now() - from) / 1000)} seconds after the click`
	);
	for (const theme of ["light", "dark"]) {
		await open(`downloads/mods/${PORTRAITS}`, theme);
		await button("Turn off").waitFor({ timeout: WAIT_MS });
		await shoot(`modfiles-25900-${theme}`);
	}
	await remove(PORTRAITS);
}

await prove("modfiles", async () => {
	await sevenZip();
	await looks();
	await portraits();
});
