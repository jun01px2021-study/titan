// The item picture of an accepted Workshop item is generated, never the
// Workshop thumbnail (#1364).
import { describe, expect, test } from "bun:test";

import { idOfPiece } from "./flair-piece";
import { PIECE_START } from "./flair-piece-options";
import { siteFlairImage, siteItemFunction } from "./site-items";
import {
	acceptedItemImage,
	DRAWN_ITEM_IMAGES,
	isSubmissionPicture,
	workshopItemImage,
} from "./workshop-item-image";

describe("workshopItemImage", () => {
	test("a name tag gets the drawn name tag, whatever picture it was sent with", () => {
		expect(
			workshopItemImage("Name Tag", "https://example.com/thumb.webp")
		).toEqual({
			how: "drawn",
			image: "images/items/name_tag.png",
			problem: null,
		});
	});

	test("calls, cries, dyes and songs get the shared picture of their type", () => {
		for (const [type, image] of Object.entries(DRAWN_ITEM_IMAGES)) {
			expect(workshopItemImage(type, "https://example.com/a.jpg").image).toBe(
				image
			);
		}
		expect(workshopItemImage(" Medic Cry ", "").image).toBe(
			"images/items/medic_call.png"
		);
	});

	test("a text item has no picture: the site draws its text", () => {
		expect(workshopItemImage("Hud Title", "https://example.com/a.png")).toEqual(
			{ how: "text", image: "", problem: null }
		);
		expect(workshopItemImage("Chat Bubble", null).how).toBe("text");
	});

	test("a death ragdoll gets the picture of its look", () => {
		const imageOf = (fn?: string) =>
			workshopItemImage("Death Ragdoll", "https://example.com/a.png", fn).image;
		expect(imageOf("Ice")).toBe("art/items/ragdoll-ice.webp");
		expect(imageOf("Not a look")).toBe("art/items/ragdoll-random.webp");
		expect(imageOf()).toBe("art/items/ragdoll-random.webp");
	});

	test("a designed look of the website is its own picture", () => {
		const id = idOfPiece(PIECE_START.nameplate, true);
		const fn = siteItemFunction({ id, source: "flair" });
		expect(workshopItemImage("Site Look", "", fn)).toEqual({
			how: "drawn",
			image: siteFlairImage(id),
			problem: null,
		});
		// A hat of the normal form still needs its picture, and so does any
		// other item that names a look.
		expect(workshopItemImage("Site Look", "", "").image).toBeNull();
		expect(workshopItemImage("Emote", "", fn).image).toBeNull();
	});

	test("other kinds use the submission's own item picture", () => {
		expect(workshopItemImage("Emote", " https://example.com/e.png ")).toEqual({
			how: "own",
			image: "https://example.com/e.png",
			problem: null,
		});
	});

	test("another kind with no item picture of its own is a failure, not a fallback", () => {
		const result = workshopItemImage("Weapon", "  ");
		expect(result.image).toBeNull();
		expect(result.problem).toContain("needs its own item picture");
	});
});

describe("acceptedItemImage", () => {
	const thumbnail = "https://example.com/card.webp";

	test("the thumbnail, the placeholder and no picture become the generated one", () => {
		for (const current of [
			thumbnail,
			"/assets/images/items/unknown.png",
			"/art/items/no-picture.webp",
			"",
			null,
		]) {
			expect(acceptedItemImage("Name Tag", current, { thumbnail }).image).toBe(
				"images/items/name_tag.png"
			);
		}
	});

	test("a picture staff set stays", () => {
		expect(
			acceptedItemImage("Name Tag", "images/items/custom.png", { thumbnail })
				.image
		).toBe("images/items/custom.png");
	});

	test("a kind that needs its own picture and has none is a problem", () => {
		for (const current of [thumbnail, ""]) {
			const picture = acceptedItemImage("Emote", current, { thumbnail });
			expect(picture.image).toBeNull();
			expect(picture.problem).toContain("needs its own item picture");
		}
	});

	test("an emote whose picture is its thumbnail too keeps it", () => {
		expect(
			acceptedItemImage("Emote", thumbnail, { itemImage: thumbnail, thumbnail })
				.image
		).toBe(thumbnail);
	});

	test("a text item needs no picture", () => {
		expect(
			acceptedItemImage("Gravestone Message", "", { thumbnail })
		).toMatchObject({ image: "", problem: null });
	});
});

describe("isSubmissionPicture", () => {
	const submission = {
		itemImage: "https://example.com/photo.jpg",
		thumbnail: "https://example.com/card.webp",
	};

	test("a drawn kind keeps neither the thumbnail nor the sent item picture", () => {
		for (const shown of Object.values(submission)) {
			expect(isSubmissionPicture("Medic Cry", shown, submission)).toBe(true);
		}
	});

	test("another kind keeps its own item picture, not the thumbnail", () => {
		expect(isSubmissionPicture("Emote", submission.itemImage, submission)).toBe(
			false
		);
		expect(isSubmissionPicture("Emote", submission.thumbnail, submission)).toBe(
			true
		);
	});

	test("a picture staff set, or none, did not come from the submission", () => {
		expect(
			isSubmissionPicture("Medic Cry", "images/items/custom.png", submission)
		).toBe(false);
		expect(
			isSubmissionPicture("Medic Cry", "", { itemImage: "", thumbnail: "" })
		).toBe(false);
	});
});
