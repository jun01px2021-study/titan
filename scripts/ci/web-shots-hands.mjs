// The `double:`, `drag:` and `picture:` steps of web-shots.mjs: what a hand does with
// the pictures of a post. Same moves as apps/web/e2e/flows/edit-post.spec.ts.
import { ADDED } from "./web-shots-post-edit.mjs";

const PHONE_WIDTH = 600;
const MOVES = 10;
const PAST_PX = 12;

async function middle(node) {
	const box = await node.boundingBox();
	if (!box) {
		throw new Error("not on the page");
	}
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A double click in the middle of it. */
export const double = (page, _name, target) =>
	page.locator(target).first().dblclick({ timeout: 10_000 });

/** `<selector> -> <selector>`: drags one past the other, by mouse or, on a phone, by finger after a hold. */
export async function drag(page, name, target) {
	const [card, onto] = target
		.split(" -> ")
		.map((selector) => page.locator(selector).first());
	const from = await middle(card);
	const to = await middle(onto);
	const past = to.x + Math.sign(to.x - from.x) * PAST_PX;
	const steps = Array.from(
		{ length: MOVES },
		(_, i) => from.x + ((past - from.x) * (i + 1)) / MOVES
	);
	if (page.viewportSize().width >= PHONE_WIDTH) {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		for (const x of steps) {
			await page.mouse.move(x, from.y);
		}
		await page.waitForTimeout(300);
		await page.mouse.up();
		console.log(`${name}: dragged with the mouse`);
		return;
	}
	const line = await page.context().newCDPSession(page);
	const finger = (type, x) =>
		line.send("Input.dispatchTouchEvent", {
			touchPoints: x === undefined ? [] : [{ x, y: from.y }],
			type,
		});
	await finger("touchStart", from.x);
	await page.waitForTimeout(700);
	for (const x of steps) {
		await finger("touchMove", x);
	}
	await page.waitForTimeout(300);
	await finger("touchEnd");
	await line.detach();
	console.log(`${name}: dragged with a finger`);
}

/** Gives a file field a picture of a map. */
export async function picture(page, _name, target) {
	const answer = await page.request.get(ADDED);
	await page
		.locator(target)
		.last()
		.setInputFiles(
			{
				buffer: await answer.body(),
				mimeType: "image/webp",
				name: "test-picture.webp",
			},
			{ timeout: 10_000 }
		);
}
