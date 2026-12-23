// The covers of the music items (#1736): each song's items get its cover once,
// a picture staff chose stays, and the list names a source for every cover.
import { beforeEach, describe, expect, test } from "bun:test";
import { mongoose, StoreItemModel } from "@hype/db";

import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { MUSIC_COVERS, type MusicCover } from "./music-cover-list";
import {
	MUSIC_COVERS_MIGRATION_ID,
	musicCoverImage,
	setMusicCovers,
} from "./music-covers";
import { MUSIC_ITEMS } from "./music-items";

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

	test("the list has every music item titan.tf adds itself", () => {
		const songs = new Set(MUSIC_COVERS.map(({ song }) => song));
		for (const { name } of MUSIC_ITEMS) {
			expect(songs).toContain(name.slice(name.indexOf(": ") + 2));
		}
	});
});
