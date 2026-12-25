// The community goal on the launcher's Home, for `launcher-shots.mjs player`.
const GOAL_CARD = /^Community goal: /u;
const WAIT_MS = 60_000;

/**
 * The community goal's card with the player's own points, then its reward's
 * card open (#1113). No goal runs on some days: nothing to shoot then.
 */
export async function goalCard(main, name, { shoot, size }) {
	const card = main.getByRole("article", { name: GOAL_CARD });
	if ((await card.count()) === 0) {
		console.log(`::notice::no community goal runs, ${name} is left out`);
		return;
	}
	await card.getByText("your points").waitFor({ timeout: WAIT_MS });
	await card.evaluate((node) =>
		node.scrollIntoView({ behavior: "instant", block: "center" })
	);
	await shoot(main, `${name}-goal`, size);
	const item = card.getByRole("button").first();
	await item.hover();
	await main.getByRole("dialog").waitFor({ timeout: WAIT_MS });
	await shoot(main, `${name}-goal-item`, size);
	await main.mouse.move(0, 0);
	await main.keyboard.press("Escape");
}
