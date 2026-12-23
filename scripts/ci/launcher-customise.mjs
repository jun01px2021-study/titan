// The sidebar's Customise mode in the released launcher, with a real mouse
// (#849, #1635): drag a row to the top, put one under another with its Move
// menu, hide one, press Done, start the page again, then reset. A picture of
// every step; a step that does nothing stops the run.
// Used by launcher-shots.mjs (`customise`).

const PAUSE_MS = 700;

const pause = () => new Promise((done) => setTimeout(done, PAUSE_MS));

/** One round in one theme. `take` shoots the window under a name. */
export async function customise(main, { again, take, until }) {
	const mode = main.getByRole("region", { name: "Customise sidebar" });
	const row = (id) => mode.locator(`[data-row="${id}"]`);
	const ids = (list) =>
		list
			.locator("[data-row]")
			.evaluateAll((all) => all.map((one) => one.dataset.row));
	const order = () =>
		ids(mode.getByRole("region", { exact: true, name: "Sidebar" }));
	const under = (name) => ids(mode.getByRole("list", { exact: true, name }));
	const press = (name) =>
		mode.getByRole("button", { exact: true, name }).click();
	const open = async () => {
		await main.getByRole("button", { name: "Customise sidebar" }).click();
		await mode.waitFor();
		await pause();
	};

	await open();
	const start = await order();
	console.log("rows", start.join(" "));
	await take("1-open");

	const grip = await row("feed").locator("[data-grip]").boundingBox();
	const first = await row(start[0]).boundingBox();
	const x = grip.x + grip.width / 2;
	await main.mouse.move(x, grip.y + grip.height / 2);
	await main.mouse.down();
	await main.mouse.move(x, first.y + 4, { steps: 10 });
	await main.locator('[data-part="landing"]').waitFor();
	await pause();
	await take("2-dragging");
	await main.mouse.up();
	await until("Feed at the top", async () => (await order())[0] === "feed");

	await row("custom").hover();
	await main.getByRole("button", { name: "Move Installations to…" }).click();
	const target = main.getByRole("menuitem", { exact: true, name: "Downloads" });
	await target.waitFor();
	await pause();
	await take("3-move-menu");
	await target.click();
	await until("Installations under Downloads", async () =>
		(await under("Downloads")).includes("custom")
	);
	await row("studio").hover();
	await press("Hide Studio");
	await pause();
	await take("4-moved");

	await press("Done");
	await mode.waitFor({ state: "detached" });
	await pause();
	await again();
	const nav = main.getByRole("navigation", { name: "Pages" });
	await nav.getByRole("button", { name: "Downloads pages" }).click();
	await nav
		.getByRole("button", { exact: true, name: "Installations" })
		.waitFor();
	const studio = nav.getByRole("button", { exact: true, name: "Studio" });
	if ((await studio.count()) > 0) {
		throw new Error("Studio is still in the sidebar");
	}
	await pause();
	await take("5-after-restart");

	await open();
	const kept = await order();
	if (kept[0] !== "feed") {
		throw new Error(`the saved order is ${kept.join(" ")}`);
	}
	await press("Reset");
	await until(
		"the default order",
		async () => (await order()).join() === start.join()
	);
	await press("Done");
	await mode.waitFor({ state: "detached" });
	console.log(
		"::notice::Customise: drag, Move menu, Hide, Done and Reset work"
	);
}
