// The rest of what a GameBanana mod can meet, in the released Titan Launcher
// (#684), with the live site: the progress of a 55 MB download and Cancel, a
// mod with two files where the player picks the older one, its update, and
// GameBanana being down (the machine's hosts file sends it nowhere) while the
// rest of the launcher goes on. Also Titan's Clear Payload Bar pack (#1515),
// made from a small stand-in for TF2's own HUD file. Runs after launcher-shots.mjs in the open
// launcher, on a throwaway machine (.github/workflows/launcher-shots.yml).
import { execFileSync } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import {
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
const LIST = "downloads/mods";
/** 55 MB: long enough to take a picture of the download. */
const BIG = 25_900;
/** Two files of 0.65 MB: version 1.11 and, three years later, 1.12. */
const TWO_FILES = 206_373;
const NOTE = ".gamebanana.json";
const HOSTS = "C:\\Windows\\System32\\drivers\\etc\\hosts";
const DOWN = "GameBanana can't be reached right now.";
/** The launcher keeps an unused connection for 90 seconds. */
const FORGET_MS = 100_000;
const BAR = "payload-bar";
const BAR_FOLDER = "titan-payload-bar";
const HUD_FILE = "hudmannvsmachinestatus";
const METER = (x, y) =>
	`"a.res"\n{\n\t"UpgradeLevelContainer"\n\t{\n\t\t"xpos" "${x}"\n\t\t"ypos" "${y}"\n\t}\n}\n`;
const BYTES = /Downloading \d+%.*B of .*a second/su;
const A_MOD = /: details$/u;

const folder = (id) => `gamebanana-${id}`;
const note = (id) => `${CUSTOM}\\${folder(id)}\\${NOTE}`;
const there = async (id) => (await readdir(CUSTOM)).includes(folder(id));
const activity = main.locator(".dl-activity:visible");
const alert = main
	.getByRole("main")
	.getByRole("alert")
	.filter({ hasText: "didn't load" });

async function progress() {
	const mod = await invoke("gamebanana_mod", { id: BIG });
	for (const theme of ["light", "dark"]) {
		await open(`${LIST}/${BIG}`, theme);
		await button("Install").click({ timeout: WAIT_MS });
		await activity.filter({ hasText: BYTES }).waitFor({ timeout: WAIT_MS });
		await shoot(`modcases-progress-${theme}`);
		// The picture takes a moment: it must still have been downloading.
		const line = (await activity.innerText()).replaceAll(/\s+/gu, " ");
		expect(BYTES.test(line), `"${mod.name}" shows its progress: ${line}`);
		await button("Cancel").click();
		await button("Install").waitFor({ timeout: WAIT_MS });
		expect(!(await there(BIG)), "Cancel installs nothing");
		// What arrived is kept for the next try: start from nothing again.
		await invoke("gamebanana_discard", { id: BIG });
	}
}

async function pickFile() {
	const mod = await invoke("gamebanana_mod", { id: TWO_FILES });
	const files = mod.files
		.filter((file) => file.clean)
		.sort((a, b) => a.added - b.added);
	expect(files.length === 2, `"${mod.name}" by ${mod.author} has two files`);
	const [old, newest] = files;
	for (const theme of ["light", "dark"]) {
		await open(`${LIST}/${TWO_FILES}`, theme);
		await button("Pick a file").click({ timeout: WAIT_MS });
		await button(`Install ${old.name}`).waitFor({ timeout: WAIT_MS });
		await shoot(`modcases-pick-file-${theme}`);
	}
	await button(`Install ${old.name}`).click();
	await main
		.getByText(`${mod.name} is installed.`)
		.waitFor({ timeout: WAIT_MS });
	const record = JSON.parse(await readFile(note(TWO_FILES), "utf8"));
	expect(
		record.fileId === old.id && record.files.length > 0,
		`the picked file ${old.name} is in: ${record.files.length} files`
	);
	await shoot("modcases-picked-dark");
	return { mod, newest, old, record };
}

async function update({ mod, newest, old, record }) {
	expect(
		(await invoke("gamebanana_updates")).length === 0,
		"a file that was there when the player picked is no update"
	);
	// As it was before the author added the newer file.
	await writeFile(
		note(TWO_FILES),
		JSON.stringify({ ...record, newest: old.added })
	);
	const row = main.getByRole("row").filter({ hasText: mod.name });
	await open("custom", "dark");
	await row
		.getByRole("button", { name: `Update ${mod.name}` })
		.waitFor({ timeout: WAIT_MS });
	await shoot("modcases-update-installations-dark");
	for (const theme of ["light", "dark"]) {
		await open(`${LIST}/${TWO_FILES}`, theme);
		await button("Update").waitFor({ timeout: WAIT_MS });
		await shoot(`modcases-update-${theme}`);
	}
	await button("Update").click();
	await button("Update").waitFor({ state: "detached", timeout: WAIT_MS });
	await main
		.getByText(`${mod.name} is installed.`)
		.waitFor({ timeout: WAIT_MS });
	const now = JSON.parse(await readFile(note(TWO_FILES), "utf8"));
	const sums = ({ files }) => files.map((file) => file.sha256).join();
	const inside = await readdir(`${CUSTOM}\\${folder(TWO_FILES)}`, {
		recursive: true,
		withFileTypes: true,
	});
	const count = inside.filter((one) => one.isFile()).length;
	expect(
		now.fileId === newest.id &&
			sums(now) !== sums(record) &&
			count === now.files.length + 1,
		`Update put ${newest.name} in the place of ${old.name}, with nothing of the old one left`
	);
	expect(
		(await invoke("gamebanana_updates")).length === 0,
		"then there is no update any more"
	);
	await shoot("modcases-updated-dark");
	return mod;
}

const forgetNames = () => execFileSync("ipconfig", ["/flushdns"]);

/** `mod` is installed. */
async function down(mod) {
	const hosts = await readFile(HOSTS, "utf8");
	const nowhere = ["gamebanana.com", "images.gamebanana.com"]
		.flatMap((host) => [`127.0.0.1 ${host}\r\n`, `::1 ${host}\r\n`])
		.join("");
	// A page that asks GameBanana for nothing, so the connection is dropped.
	await open("home", "dark");
	await writeFile(HOSTS, `${hosts}\r\n${nowhere}`);
	try {
		forgetNames();
		await sleep(FORGET_MS);
		for (const theme of ["light", "dark"]) {
			for (const [page, title, file] of [
				[LIST, "Mods didn't load", "list"],
				[`${LIST}/${BIG}`, "This mod didn't load", "mod"],
			]) {
				await open(page, theme);
				await alert.filter({ hasText: DOWN }).waitFor({ timeout: WAIT_MS });
				expect(
					(await alert.innerText()).includes(title),
					`GameBanana down, ${page}: "${title}. ${DOWN}"`
				);
				await shoot(`modcases-down-${file}-${theme}`);
			}
		}
		await rest(mod);
		await open(LIST, "dark");
		await alert.filter({ hasText: DOWN }).waitFor({ timeout: WAIT_MS });
	} finally {
		await writeFile(HOSTS, hosts);
		forgetNames();
	}
	await alert.getByRole("button", { name: "Retry" }).click();
	await main
		.getByRole("button", { name: A_MOD })
		.first()
		.waitFor({ timeout: WAIT_MS });
	await shoot("modcases-down-then-back-dark");
	expect(true, "once GameBanana is back, Retry loads the mods");
}

/** Titan's own downloads, home, and the installed mod while it is down. */
async function rest(mod) {
	const { packs } = await invoke("list_content_packs");
	expect(packs.length > 0, `Titan still lists its ${packs.length} downloads`);
	for (const page of ["home", "downloads"]) {
		await open(page, "dark");
		expect((await alert.count()) === 0, `${page} shows no error`);
		await shoot(`modcases-down-${page}-dark`);
	}
	await open("custom", "dark");
	await main
		.getByRole("row")
		.filter({ hasText: mod.name })
		.waitFor({ timeout: WAIT_MS });
	await shoot("modcases-down-installations-dark");
	for (const [name, on] of [
		["Disable", false],
		["Enable", true],
	]) {
		await main
			.getByRole("switch", { name: `${name} ${folder(TWO_FILES)}` })
			.click();
		await main
			.getByRole("switch", {
				name: `${on ? "Disable" : "Enable"} ${folder(TWO_FILES)}`,
			})
			.waitFor({ timeout: WAIT_MS });
		expect(
			(await there(TWO_FILES)) === on,
			`an installed mod still turns ${on ? "on" : "off"}`
		);
	}
}

/** A `tf2_misc_dir.vpk` (version 2) that holds only the HUD file. */
function vpk(text) {
	const entry = Buffer.alloc(18);
	entry.writeUInt16LE(0x7f_ff, 6);
	entry.writeUInt32LE(text.length, 12);
	entry.writeUInt16LE(0xff_ff, 16);
	const tree = Buffer.concat([
		Buffer.from(`res\0resource/ui\0${HUD_FILE}\0`),
		entry,
		Buffer.alloc(3),
	]);
	const head = Buffer.alloc(28);
	head.writeUInt32LE(0x55_aa_12_34, 0);
	head.writeUInt32LE(2, 4);
	head.writeUInt32LE(tree.length, 8);
	return Buffer.concat([head, tree, Buffer.from(text)]);
}

async function payloadBar() {
	const before = (await readdir(CUSTOM)).sort().join();
	await writeFile(`${CUSTOM}\\..\\tf2_misc_dir.vpk`, vpk(METER(0, 0)));
	await invoke("install_content_pack", { key: BAR, mode: "install" });
	const made = await readFile(
		`${CUSTOM}\\${BAR_FOLDER}\\resource\\ui\\${HUD_FILE}.res`,
		"utf8"
	);
	expect(
		made === METER("c-62", "-148"),
		"Clear Payload Bar moves the meter and changes nothing else in the file"
	);
	await open("downloads", "dark");
	await shoot("modcases-payload-bar-dark");
	await invoke("uninstall_content_pack", { key: BAR });
	expect(
		(await readdir(CUSTOM)).sort().join() === before,
		"Remove leaves tf/custom as it was before Clear Payload Bar"
	);
}

await prove("modcases", async () => {
	await payloadBar();
	await progress();
	const mod = await update(await pickFile());
	await down(mod);
	await invoke("delete_custom_entry", {
		enabled: true,
		name: folder(TWO_FILES),
	});
	expect(!(await there(TWO_FILES)), "the mod's files are gone again");
});
