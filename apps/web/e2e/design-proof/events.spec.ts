// Events: players who were there rate one that has ended and only its hosts and
// staff read it (#389); a new event costs gems, which come back when staff
// reject it (#396).
import { expect, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { me, runId } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, giveReason, shoot } from "./kit";

test.describe.configure({ mode: "default" });

const HOUR = 3_600_000;
const COMMENT = "Great pace, and the last wave was wild.";
const HOSTS_ONLY = "Only the hosts and staff see this.";
const SAVED_ID = /event=([a-f0-9]{24})/;

/** An event of HOST that ended an hour ago; KEY's player said they would come. */
const ENDED_EVENT = `
	const HOUR = 3_600_000;
	const host = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.HOST)
		),
	});
	const event = await db.EventModel.create({
		canRegister: true,
		description: "One round of every payload map.",
		endAt: new Date(Date.now() - HOUR),
		hostId: host._id,
		hostSteamId: host.steamId,
		rsvpCounts: { maybe: 0, no: 0, yes: 1 },
		startAt: new Date(Date.now() - 3 * HOUR),
		title: process.env.TITLE,
	});
	await db.EventRegistrationModel.create({
		eventId: event._id,
		respondedAt: new Date(Date.now() - 4 * HOUR),
		response: "yes",
		steamId: user.steamId,
		userId: user._id,
	});
	console.log("event=" + event._id);
`;

test("a player rates an event, its host reads it, staff take a comment off", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const player = await enter(browser, "user");
	const said = inDatabase("an event that has ended", ENDED_EVENT, {
		HOST: ROLE_USERS.user2,
		KEY: ROLE_USERS.user,
		TITLE: `Payload marathon ${runId()}`,
	});
	const path = `/events/${SAVED_ID.exec(said)?.[1]}`;

	const { page } = player;
	await page.goto(path);
	const form = page.locator("form").filter({ hasText: "Comment (optional)" });
	const four = form.getByRole("radio", { name: "4 stars" });
	await expect(form).toBeVisible(SLOW);
	await expect(async () => {
		await four.press("Space");
		await expect(four).toBeChecked({ timeout: 1000 });
	}).toPass(SLOW);
	await form.getByLabel("Comment (optional)").fill(COMMENT);
	await shoot(page, "389-player-rates", form);
	await form.getByRole("button", { name: "Send rating" }).click();
	await expect(page.getByText("Thanks for your rating")).toBeVisible();
	await expect(page.getByText(HOSTS_ONLY)).toHaveCount(0);

	const host = await enter(browser, "user2");
	await host.page.goto(path);
	const spread = host.page.getByRole("list", { name: "Ratings by stars" });
	await expect(host.page.getByText(HOSTS_ONLY)).toBeVisible(SLOW);
	await expect(host.page.getByText(COMMENT)).toBeVisible();
	await expect(
		host.page.getByRole("button", { exact: true, name: "Remove" })
	).toHaveCount(0);
	await shoot(host.page, "389-host-reads", spread);

	const staff = await enter(browser, "admin");
	await staff.page.goto(path);
	await expect(staff.page.getByText(COMMENT)).toBeVisible(SLOW);
	await staff.page.getByRole("button", { exact: true, name: "Remove" }).click();
	await giveReason(staff.page, "Remove this comment?", "Demo check", "Remove");
	await expect(staff.page.getByText("Comment removed")).toBeVisible();
	await expect(staff.page.getByText(COMMENT)).toHaveCount(0);

	await page.reload();
	await expect(page.getByText("Staff removed your comment.")).toBeVisible(SLOW);
	for (const { context } of [player, host, staff]) {
		await context.close();
	}
});

test("a new event costs gems, and a rejected one gives them back", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const host = await enter(browser, "user2");
	const staff = await enter(browser, "admin");
	const gems = async () => (await me(host.api)).balances.gems;
	const at = (hours: number) =>
		new Date(Date.now() + hours * HOUR).toISOString();

	await host.page.goto("/events/new");
	const price = host.page.getByText("Creating this event costs");
	await expect(price).toBeVisible(SLOW);
	await expect(price).toContainText("100");
	await shoot(host.page, "396-price", price);

	const before = await gems();
	const event = await write<{ id: string }>(host.api, "POST", "/api/events", {
		endAt: at(30),
		gems: 100,
		startAt: at(28),
		title: `Paid night ${runId()}`,
	});
	expect(await gems()).toBe(before - 100);
	await write(staff.api, "POST", `/api/events/${event.id}/delete`, {
		reason: "Demo check: a date is missing",
	});
	expect(await gems()).toBe(before);

	await staff.page.goto("/admin/events");
	const field = staff.page.getByLabel("Gems", { exact: true });
	await expect(field).toHaveValue("100", SLOW);
	await shoot(staff.page, "396-staff-price", field);
	const form = staff.page.locator("form").filter({ has: field });
	await field.fill("120");
	await form.getByLabel("Reason").fill("Demo check of the price");
	await form.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(
		staff.page.getByText("Saved. New events cost this from now on.")
	).toBeVisible();
	await host.page.reload();
	await expect(price).toContainText("120", SLOW);
	await host.context.close();
	await staff.context.close();
});
