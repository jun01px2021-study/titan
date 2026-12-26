// The player's own loadout presets (#2024), at desktop 1440 and phone 390: one
// more than the eight of before, a name, an item for one class only and a
// shuffle, all still there after a reload, and the other presets as they were.
// With E2E_PROOF_SHOTS=1 (e2e-one.yml) it also attaches shots.
import { expect, type Locator, type TestInfo, test } from "@playwright/test";

import { forceTheme } from "../fixtures";
import { type Api, clearRewards, clickUntil, openSession } from "./helpers";

const SHOTS = process.env.E2E_PROOF_SHOTS === "1";

const VIEWS = [
	{ size: { height: 900, width: 1440 }, theme: "dark" },
	{ size: { height: 844, width: 390 }, theme: "light" },
] as const;

const PRESETS = "/api/inventory/loadout/presets";
/** The items of a preset for one class: the Medic is class 5. */
const medicLayer = (preset: number) => 500_000 + preset;

interface Presets {
	layers: Record<string, { slot: number }[]>;
	presets: { id: number; name: string; perClass: boolean }[];
}

async function presetsOf(api: Api): Promise<Presets> {
	const { body, status } = await api.get<Presets>(PRESETS);
	expect(status).toBe(200);
	return body;
}

/** Everything saved in presets other than `mine`. */
const others = ({ layers, presets }: Presets, mine: number) => ({
	layers: Object.fromEntries(
		Object.entries(layers).filter(
			([layer, picks]) => Number(layer) % 100_000 !== mine && picks.length > 0
		)
	),
	presets: presets.filter(({ id }) => id !== mine),
});

test("a new preset takes a name, an item per class and a shuffle (#2024)", async ({
	browser,
}, info: TestInfo) => {
	test.setTimeout(240_000);
	for (const { size, theme } of VIEWS) {
		const at = `${size.width}-${theme}`;
		const touch = size.width < 768;
		const { api, context, page } = await openSession(browser, "user2", {
			touch,
		});
		const press = (target: Locator) => (touch ? target.tap() : target.click());
		const look = async (what: string) => {
			if (SHOTS) {
				await page
					.waitForLoadState("networkidle", { timeout: 5000 })
					.catch(() => undefined);
				await info.attach(`2024-${what}-${at}.png`, {
					body: await page.screenshot(),
					contentType: "image/png",
				});
			}
		};
		await page.setViewportSize(size);
		await forceTheme(page, theme);
		await clearRewards(api);
		const before = await presetsOf(api);
		expect(before.presets.length).toBeGreaterThanOrEqual(8);

		// One more preset, on screen at once.
		await page.goto("/loadout");
		const tabs = page.getByRole("tab");
		await expect(page.getByRole("heading", { name: "Preset A" })).toBeVisible();
		const added = page.waitForResponse(
			(r) => r.url().endsWith(PRESETS) && r.request().method() === "POST"
		);
		await press(page.getByRole("button", { name: "Add a preset" }));
		const { id } = (await (await added).json()) as { id: number };
		expect(before.presets.map((preset) => preset.id)).not.toContain(id);

		// Its name.
		const name = `Medic ${size.width}`;
		const settings = page.getByRole("dialog").filter({
			hasText: "Use it by itself on",
		});
		// A menu on a desktop, a sheet with buttons on a phone.
		const rename = page.getByRole(touch ? "button" : "menuitem", {
			name: "Name and classes",
		});
		await clickUntil(
			page.getByRole("button", { name: /^More for Preset / }),
			rename
		);
		await press(rename);
		await settings.getByLabel("Name").fill(name);
		await look("name");
		await press(settings.getByRole("button", { name: "Save" }));
		await expect(settings).toBeHidden();
		await expect(page.getByRole("heading", { name })).toBeVisible();
		await expect(tabs.filter({ hasText: name })).toBeVisible();

		// An item for the Medic only.
		await press(page.getByRole("switch", { name: "Different per class" }));
		// The row of the preset has "All"; the one of the weapons has not.
		const classes = page
			.getByRole("group", { name: "Class" })
			.filter({ has: page.getByRole("button", { exact: true, name: "All" }) });
		await press(classes.getByRole("button", { exact: true, name: "Medic" }));
		await expect(
			classes.getByRole("button", { exact: true, name: "Medic" })
		).toHaveAttribute("aria-pressed", "true");
		const bubble = page.getByRole("button", { name: /^Bubble 1\b/ }).first();
		await bubble.scrollIntoViewIfNeeded();
		await press(bubble);
		const picker = page
			.getByRole("dialog")
			.filter({ hasText: "Select item to equip" });
		await expect(picker).toContainText("Medic");
		await look("pick");
		const saved = page.waitForResponse(
			(r) =>
				r.url().includes(`/api/inventory/loadout/${medicLayer(id)}/`) &&
				r.request().method() === "PUT"
		);
		await press(picker.getByRole("listitem").first().getByRole("button"));
		expect((await saved).status()).toBe(200);

		// All of it is still there after a reload, and only there.
		const after = await presetsOf(api);
		expect(after.presets.find((preset) => preset.id === id)).toMatchObject({
			name,
			perClass: true,
		});
		expect(after.layers[String(medicLayer(id))]).toHaveLength(1);
		expect(after.layers[String(id)] ?? []).toHaveLength(0);
		expect(others(after, id)).toEqual(others(before, id));
		await page.reload();
		await press(tabs.filter({ hasText: name }));
		await expect(page.getByRole("heading", { name })).toBeVisible();
		await page.evaluate(() => window.scrollTo(0, 0));
		await look("preset");

		// A shuffle fills it, and leaves the other presets alone.
		const now = page.getByRole("button", { name: "Shuffle now" });
		await clickUntil(
			page.getByRole("button", { exact: true, name: "Shuffle" }),
			now
		);
		await press(page.getByRole("dialog").getByText("All my items"));
		await look("shuffle");
		const shuffled = page.waitForResponse(
			(r) => r.url().endsWith("/shuffle") && r.request().method() === "POST"
		);
		await press(now);
		expect((await shuffled).status()).toBe(200);
		expect(others(await presetsOf(api), id)).toEqual(others(before, id));

		const removed = await api.send("DELETE", `${PRESETS}/${id}`);
		expect(removed.status).toBe(200);
		expect(others(await presetsOf(api), id)).toEqual(others(before, id));
		await context.close();
	}
});
