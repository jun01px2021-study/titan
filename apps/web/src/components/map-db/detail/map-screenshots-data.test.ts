/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";

import { waitingFor } from "./map-screenshots-data";

const shot = (over: Partial<GallerySubmission>): GallerySubmission => ({
	caption: null,
	createdAt: "2026-12-01T00:00:00.000Z",
	decidedAt: null,
	galleryKey: null,
	height: 1080,
	id: "a",
	imageUrl: "/api/gallery/submissions/a/image",
	map: "koth_harvest_final",
	place: "map",
	rejectReason: null,
	showName: true,
	status: "pending",
	takenDown: false,
	width: 1920,
	year: 2026,
	...over,
});

describe("the player's own waiting screenshots", () => {
	test("only pending ones sent to this map's gallery", () => {
		const mine = [
			shot({ id: "here" }),
			shot({ id: "wall", place: "wall" }),
			shot({ id: "other", map: "pl_upward" }),
			shot({ id: "done", status: "accepted" }),
			shot({ id: "no", status: "rejected" }),
		];
		expect(waitingFor("koth_Harvest_final", mine).map(({ id }) => id)).toEqual([
			"here",
		]);
		expect(waitingFor("cp_dustbowl", mine)).toEqual([]);
	});
});
