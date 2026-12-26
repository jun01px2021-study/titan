// setup-mvm-additions.sh (titantf/titan#805): the MvM server installs the robot icons of
// mode-mvm-additions.txt from the FastDL into tf/custom/titan-mvm-additions, each hash checked, so titan-mvm
// (#890) finds them on disk and sends them. Runs the script with a fake FastDL. `bun run game:test`.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync, which } from "bun";
import { ADDITIONS_PATH } from "./mvm-assets";

const ROOT = resolve(import.meta.dir, "../..");
const SERVER = join(ROOT, "game/server");
const read = (path: string) =>
	readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const blob = (data: string) =>
	createHash("sha1")
		.update(`blob ${Buffer.byteLength(data)}\0${data}`)
		.digest("hex");
const SHA1 = /^[0-9a-f]{40}$/u;
const LISTED =
	/^(materials|models|sound)\/[a-z0-9_ ./-]+\.(vmt|vtf|mdl|vvd|vtx|phy|wav|mp3)$/u;
const ZEUS_COPY = [
	"materials/hud/leaderboard_class_heavy_ludmila_herp.vtf",
	"materials/hud/leaderboard_class_medic_armored.vmt",
	"materials/hud/leaderboard_class_pyro_degreaser.vmt",
	"materials/hud/leaderboard_class_scout_fan_push.vtf",
	"materials/hud/leaderboard_class_sniper_bow_spammer.vmt",
	"materials/hud/leaderboard_class_sniper_bow_spammer.vtf",
	"materials/hud/leaderboard_class_tank_uber.vmt",
	"materials/hud/leaderboard_class_tank_uber.vtf",
];

describe("mode-mvm-additions.txt on the MvM servers (#805)", () => {
	test("setup-potato-memes.sh sources the installer in its MvM block", () => {
		const potato = read(join(SERVER, "setup-potato-memes.sh"));
		const block = potato.slice(
			potato.indexOf("if [[ $TITAN_GAMEMODES == mvm ]]")
		);
		expect(block).toContain('. "$G/server/setup-mvm-additions.sh"');
	});

	test("the FastDL hash column is on the eight names whose FastDL copy differs, lower case paths", () => {
		const rows = read(join(ROOT, ADDITIONS_PATH))
			.split("\n")
			.filter((line) => line && !line.startsWith("#"))
			.map((line) => line.split("\t"));
		const zeus = rows.filter((cells) => cells.length === 6);
		expect(zeus.map((cells) => cells[4]).sort()).toEqual(ZEUS_COPY);
		for (const cells of zeus) {
			expect(cells[5]).toMatch(SHA1);
			expect(cells[5]).not.toBe(cells[0]);
		}
		for (const cells of rows) {
			expect(cells.length === 5 || cells.length === 6).toBe(true);
			expect(cells[4]).toMatch(LISTED);
		}
	});

	const tools = ["bash", "bzip2", "sha1sum", "install", "find"];
	describe.skipIf(
		process.platform === "win32" || tools.some((tool) => !which(tool))
	)("the script, against a fake FastDL", () => {
		let root: string;
		const tf = () => join(root, "tf/custom/titan-mvm-additions/materials/hud");
		const fastdl = (path: string, text: string) => {
			const file = join(root, "zeus", path);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, text);
			spawnSync(["bzip2", "-f", file]);
		};
		const list = (rows: string[]) => {
			mkdirSync(join(root, "g/custom/mvm"), { recursive: true });
			writeFileSync(
				join(root, "g/custom/mvm/mode-mvm-additions.txt"),
				`# header\n${rows.join("\n")}\n`
			);
		};
		const row = (sha: string, name: string, zeus?: string) =>
			[
				sha,
				"1",
				"o/r@x",
				name,
				`materials/hud/${name}`,
				...(zeus ? [zeus] : []),
			].join("\t");
		const run = () => {
			const potato = read(join(SERVER, "setup-potato-memes.sh"));
			const blobFn = potato
				.split("\n")
				.find((l) => l.startsWith("potato_blob()"));
			const script = `set -euo pipefail
G='${root}/g' TF='${root}/tf' VENDOR_CACHE='${root}/cache' LOG='${root}/log'
say() { echo "$*"; }; as_tf2() { "$@"; }; tf2_install() { install -C -m 644 "$@"; }
curl() { local url=\${!#}; cat "${root}/zeus/\${url#https://zeus.titan.tf/tf/}"; }
${blobFn}
. '${join(SERVER, "setup-mvm-additions.sh")}'`;
			const out = spawnSync(["bash", "-c", script]);
			expect(out.exitCode).toBe(0);
			return out.stdout.toString().trim();
		};

		beforeAll(() => {
			root = mkdtempSync(join(tmpdir(), "mvm-additions-"));
			fastdl("materials/hud/a.vmt", "pinned a");
			fastdl("materials/hud/b.vtf", "older b on the FastDL");
			fastdl("materials/hud/c.vmt", "not what the list pins");
		});
		afterAll(() => rmSync(root, { force: true, recursive: true }));

		test("installs hash-checked copies, the FastDL hash when listed, skips a bad one", () => {
			list([
				row(blob("pinned a"), "a.vmt"),
				row(blob("newer b"), "b.vtf", blob("older b on the FastDL")),
				row(blob("pinned c"), "c.vmt"),
			]);
			expect(run()).toBe(
				"MvM icon additions (#805): 2 of 3 in tf/custom/titan-mvm-additions, 1 download or hash FAILED (see " +
					`${root}/log)`
			);
			expect(read(join(tf(), "a.vmt"))).toBe("pinned a");
			expect(read(join(tf(), "b.vtf"))).toBe("older b on the FastDL");
			expect(existsSync(join(tf(), "c.vmt"))).toBe(false);
			expect(read(join(root, "log"))).toContain(
				"titan-mvm-additions FAILED: materials/hud/c.vmt"
			);
		}, 30_000);

		test("runs again without downloading, and a file that left the list leaves the folder", () => {
			rmSync(join(root, "zeus"), { force: true, recursive: true });
			list([row(blob("pinned a"), "a.vmt")]);
			expect(run()).toBe(
				"MvM icon additions (#805): 1 of 1 in tf/custom/titan-mvm-additions"
			);
			expect(read(join(tf(), "a.vmt"))).toBe("pinned a");
			expect(existsSync(join(tf(), "b.vtf"))).toBe(false);
		}, 30_000);
	});
});
