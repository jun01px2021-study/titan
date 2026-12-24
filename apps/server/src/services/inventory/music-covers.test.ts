// The covers of the music items (#1736): each song's items get its cover once,
// a picture staff chose stays, and the list names a source for every cover.
import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { ROUND_MUSIC, ROUND_START_MUSIC } from "@hype/contracts/round-music";
import { DRAWN_ITEM_IMAGES } from "@hype/contracts/workshop-item-image";
import { mongoose, StoreItemModel } from "@hype/db";
import { Glob } from "bun";

import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { MUSIC_COVERS, type MusicCover } from "./music-cover-list";
import {
	MUSIC_COVERS_MIGRATION_ID,
	MUSIC_PREFIXES,
	musicCoverImage,
	SHARED_RECORDS,
	setMusicCovers,
} from "./music-covers";
import { MUSIC_ITEMS } from "./music-items";
import { ROUND_MUSIC_ITEMS } from "./round-music-items";

setupInventoryDatabase();

const COVER_NAME = /^[a-z0-9-]+$/;
const RECORD = "images/items/rem.png";
const SONG: MusicCover = {
	cover: "band-song",
	link: "https://musicbrainz.org/release-group/x",
	release: "Band – Song",
	song: "Band - Song",
	status: "matched",
};
const add = (name: string, image: string) =>
	makeItem({ image, name, type: "REM" });
const imageOf = async (name: string) =>
	(await StoreItemModel.findOne({ name }).lean())?.image;

describe("music covers (#1736)", () => {
	beforeEach(async () => {
		await mongoose.connection
			.collection<{ _id: string }>("data_migrations")
			.deleteOne({ _id: MUSIC_COVERS_MIGRATION_ID });
	});

	test("every kind of item of the song gets the cover, others do not", async () => {
		await add("REM: Band - Song", RECORD);
		await add(
			"Dispenser Music: Band - Song",
			"images/items/dispenser_music_2.png"
		);
		await add("REM: Band - Song (Remix)", RECORD);
		expect(await setMusicCovers([SONG])).toBe(2);
		const cover = musicCoverImage("band-song");
		expect(await imageOf("REM: Band - Song")).toBe(cover);
		expect(await imageOf("Dispenser Music: Band - Song")).toBe(cover);
		expect(await imageOf("REM: Band - Song (Remix)")).toBe(RECORD);
	});

	test("a picture staff chose stays, also after they took a cover off", async () => {
		await add("REM: Band - Song", "images/items/own.png");
		await add("Spawn Music: Band - Song", RECORD);
		expect(await setMusicCovers([SONG])).toBe(1);
		expect(await imageOf("REM: Band - Song")).toBe("images/items/own.png");
		await StoreItemModel.updateOne(
			{ name: "Spawn Music: Band - Song" },
			{ $set: { image: RECORD } }
		);
		expect(await setMusicCovers([SONG])).toBe(0);
		expect(await imageOf("Spawn Music: Band - Song")).toBe(RECORD);
	});

	test("a song without items gets its cover when it has one", async () => {
		expect(await setMusicCovers([SONG])).toBe(0);
		await add("REM: Band - Song", RECORD);
		expect(await setMusicCovers([SONG])).toBe(1);
	});

	test("no sure match keeps the drawn record", async () => {
		await add("REM: Band - Song", RECORD);
		const none: MusicCover = {
			...SONG,
			cover: null,
			link: null,
			status: "none",
		};
		expect(await setMusicCovers([none])).toBe(0);
		expect(await imageOf("REM: Band - Song")).toBe(RECORD);
	});

	test("the list has each song once, and a source for every cover", () => {
		const songs = MUSIC_COVERS.map(({ song }) => song);
		expect(new Set(songs).size).toBe(songs.length);
		for (const { cover, link, release, status } of MUSIC_COVERS) {
			if (status === "matched") {
				expect(cover).toMatch(COVER_NAME);
				expect(link).toStartWith("https://");
				expect(release).not.toBe("");
			}
			if (status === "none") {
				expect(cover).toBeNull();
			}
		}
	});

	test("the round music has its covers, old copies too (#1903)", async () => {
		await Promise.all(ROUND_MUSIC_ITEMS.map(({ name }) => add(name, RECORD)));
		const staff = "Round Start Music: Conga";
		await StoreItemModel.updateOne(
			{ name: staff },
			{ $set: { image: "images/items/own.png" } }
		);
		expect(await setMusicCovers()).toBe(ROUND_MUSIC_ITEMS.length - 1);
		expect(await imageOf(staff)).toBe("images/items/own.png");
		expect(await imageOf("Round Music: Medic!")).toBe(
			musicCoverImage("team-fortress-2-soundtrack")
		);
		expect(await imageOf("Round Start Music: Tank Wave")).toBe(
			musicCoverImage("round-start-tank-wave")
		);
	});

	test("every music item titan.tf adds itself has a line, and a cover unless it has a picture", () => {
		const covers = new Map(
			MUSIC_COVERS.map(({ cover, song }) => [song, cover])
		);
		const items = [...MUSIC_ITEMS, ...ROUND_MUSIC_ITEMS];
		expect(ROUND_MUSIC_ITEMS).toHaveLength(
			ROUND_MUSIC.length + ROUND_START_MUSIC.length
		);
		for (const { image, name } of items) {
			const [prefix = ""] = name.split(": ", 1);
			const song = name.slice(prefix.length + 2);
			expect(MUSIC_PREFIXES).toContain(prefix);
			expect([...covers.keys()]).toContain(song);
			if (SHARED_RECORDS.includes(image)) {
				expect({ cover: covers.get(song), name }).toEqual({
					cover: expect.stringMatching(COVER_NAME),
					name,
				});
			}
		}
	});

	// A new kind of music item starts out with a shared record. Give it a line
	// per track in ./music-cover-list.ts, its name prefix in MUSIC_PREFIXES, add
	// its items to the test above, and then its file here.
	test("no other code makes items with a shared record", () => {
		const root = `${import.meta.dir}/../..`;
		const files: string[] = [];
		for (const file of new Glob("{jobs,routes,services}/**/*.ts").scanSync(
			root
		)) {
			if (file.endsWith(".test.ts")) {
				continue;
			}
			const text = readFileSync(`${root}/${file}`, "utf8");
			if (SHARED_RECORDS.some((record) => text.includes(record))) {
				files.push(file.replaceAll("\\", "/"));
			}
		}
		expect(files.sort()).toEqual([
			"services/inventory/music-covers.ts",
			"services/inventory/music-items.ts",
			"services/inventory/round-music-items.ts",
		]);
	});

	test("every Workshop type drawn as a record can get a cover", () => {
		const types = Object.entries(DRAWN_ITEM_IMAGES).flatMap(([type, image]) =>
			SHARED_RECORDS.includes(image) ? [type] : []
		);
		for (const type of types) {
			// Dispenser Themes are the one type named otherwise in their items.
			expect(MUSIC_PREFIXES).toContain(
				type === "Dispenser Theme" ? "Dispenser Music" : type
			);
		}
	});
});
