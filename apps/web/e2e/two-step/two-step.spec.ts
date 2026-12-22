// Staff two-step sign-in from the first notice to a lost phone (#484), with
// the real server script. It switches the rule on for the whole site, so it
// runs alone, never next to the other suites (playwright.config.ts):
//   E2E_TWO_STEP=1 bun run test:e2e -- --project two-step
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

import { BASE_URL } from "../env";
import { routeDemoCdn } from "../fixtures";
import {
	AuthenticatorApp,
	addPasskeyDevice,
	endSetupTime,
	expectState,
	shoot,
	signIn,
	twoStepScript,
} from "./kit";

/** Demo accounts (scripts/seed-demo/data.ts): the owner, an admin, a mod. */
const OWNER = { key: "root", steamId: "76561198860265729" };
const ADMIN = { key: "u02", name: "Halcyon" };
const MOD = { key: "u03" };
const SECURITY = "/settings/security";
const RECOVERY_CODE = /^[A-Z0-9]{5}-[A-Z0-9]{5}$/;
const CONSOLE = /^[^?]+\/admin(?:\/|$)/;
const TO_CHECK = /\/two-step\?next=/;
const ENDED_SOME = /ended [1-9]/;

test.describe.configure({ mode: "serial" });
test.setTimeout(240_000);

interface Seat {
	context: BrowserContext;
	page: Page;
}
const seats: Seat[] = [];
let owner: Seat;
let admin: Seat;
let mod: Seat;
let ownerApp: AuthenticatorApp;
let ownerCodes: string[];

const button = (page: Page, name: string) =>
	page.getByRole("button", { exact: true, name });
const heading = (page: Page, name: string) =>
	page.getByRole("heading", { name });

test.beforeAll(async ({ browser }) => {
	const open = async (key: string): Promise<Seat> => {
		const context = await browser.newContext({ baseURL: BASE_URL });
		await signIn(context, key);
		const page = await context.newPage();
		await routeDemoCdn(page);
		const seat = { context, page };
		seats.push(seat);
		return seat;
	};
	owner = await open(OWNER.key);
	admin = await open(ADMIN.key);
	mod = await open(MOD.key);
	await addPasskeyDevice(mod.page);
});

test.afterAll(async () => {
	twoStepScript("--off");
	await Promise.all(seats.map((seat) => seat.context.close()));
});

/** The recovery codes on screen; ticks "saved" and goes on. */
async function saveCodes(page: Page, shot?: string): Promise<string[]> {
	await expect(heading(page, "Save your recovery codes")).toBeVisible();
	const codes = await page.getByText(RECOVERY_CODE).allTextContents();
	expect(codes).toHaveLength(10);
	if (shot) {
		await shoot(page, shot);
	}
	await page.getByRole("checkbox", { name: "I saved these codes" }).click();
	await button(page, "Done").click();
	await expect(page.getByText("On", { exact: true }).first()).toBeVisible();
	return codes;
}

/** Connects an authenticator app on Settings, Security. */
async function connectApp(page: Page, shots = false) {
	await page.goto(SECURITY);
	const started = page.waitForResponse((res) =>
		res.url().endsWith("/two-step/app/start")
	);
	await button(page, "Use an authenticator app").click();
	const { key } = (await (await started).json()) as { key: string };
	const app = new AuthenticatorApp(key);
	await expect(heading(page, "Connect your authenticator app")).toBeVisible();
	if (shots) {
		await shoot(page, "03-connect-app");
	}
	await page.getByLabel("6-digit code for titan.tf").fill(await app.code());
	const codes = await saveCodes(page, shots ? "04-recovery-codes" : undefined);
	return { app, codes };
}

test("the notice: tools stay open and staff set up a second step", async () => {
	expect(twoStepScript("--start")).toContain("notice started");
	await expectState(owner.page, "notice");
	await owner.page.goto("/admin");
	await expect(owner.page).toHaveURL(CONSOLE);
	await expect(
		owner.page.getByText("Set up two-step sign-in before")
	).toBeVisible();
	await shoot(owner.page, "01-notice");

	await owner.page.goto(SECURITY);
	await expect(button(owner.page, "Use a passkey")).toBeVisible();
	await shoot(owner.page, "02-security-off");
	({ app: ownerApp, codes: ownerCodes } = await connectApp(owner.page, true));
	await shoot(owner.page, "05-security-on");
	await expectState(owner.page, "ok");

	await mod.page.goto(SECURITY);
	await button(mod.page, "Use a passkey").click();
	await saveCodes(mod.page);
	await expect(
		mod.page.getByRole("button", { name: "Remove the passkey" })
	).toBeVisible();
	await shoot(mod.page, "06-passkey-on");
});

test("the deadline: a new sign-in asks for the second step", async () => {
	expect(endSetupTime()).toMatch(ENDED_SOME);
	twoStepScript("--enforce-at", "now");
	await signIn(owner.context, OWNER.key);
	await expectState(owner.page, "confirm");
	await owner.page.goto("/admin");
	await expect(owner.page).toHaveURL(TO_CHECK);
	const code = owner.page.getByLabel("6-digit code from your");
	await expect(code).toBeVisible();
	await shoot(owner.page, "07-confirm-app");
	await code.fill(await ownerApp.code());
	await expect(owner.page).toHaveURL(CONSOLE);

	await signIn(mod.context, MOD.key);
	await mod.page.goto("/admin");
	await expect(button(mod.page, "Use your passkey")).toBeVisible();
	await shoot(mod.page, "08-confirm-passkey");
	await button(mod.page, "Use your passkey").click();
	await expect(mod.page).toHaveURL(CONSOLE);
});

test("a recovery code opens the console once", async () => {
	const [first = ""] = ownerCodes;
	const use = async () => {
		await signIn(owner.context, OWNER.key);
		await owner.page.goto("/admin");
		await button(owner.page, "Use a recovery code").click();
		await owner.page.getByLabel("One of your recovery codes").fill(first);
	};
	await use();
	await shoot(owner.page, "09-recovery-code");
	await button(owner.page, "Use this recovery code").click();
	await expect(owner.page).toHaveURL(CONSOLE);

	await use();
	await button(owner.page, "Use this recovery code").click();
	await expect(
		owner.page.getByLabel("One of your recovery codes")
	).toHaveAttribute("aria-invalid", "true");
	await expect(owner.page).toHaveURL(TO_CHECK);
});

test("who missed the deadline waits for an owner, who confirms every time", async () => {
	await expectState(admin.page, "setup");
	await admin.page.goto("/admin");
	await expect(
		heading(admin.page, "Closed until you set up two-step sign-in")
	).toBeVisible();
	await shoot(admin.page, "10-closed");
	await admin.page.goto(SECURITY);
	await expect(
		admin.page.getByText("The time to set this up is over")
	).toBeVisible();
	await expect(button(admin.page, "Use an authenticator app")).toHaveCount(0);
	await shoot(admin.page, "11-wait-for-owner");

	const { page } = owner;
	await signIn(owner.context, OWNER.key);
	await page.goto("/admin");
	await page.getByLabel("6-digit code from your").fill(await ownerApp.code());
	await expect(page).toHaveURL(CONSOLE);
	await page.goto("/admin/staff");
	await button(page, `Allow ${ADMIN.name} to set up two-step sign-in`).click();
	await page.getByLabel("Reason").fill("Voice call, missed the deadline");
	await shoot(page, "12-allow-setup");
	await button(page, "Allow").click();
	await expect(page.getByText("This action asks every time.")).toBeVisible();
	await shoot(page, "13-confirm-action");
	await page.getByLabel("6-digit code from your").fill(await ownerApp.code());
	await expect(
		page.getByText(`${ADMIN.name} can set up two-step sign-in now`)
	).toBeVisible();

	await expectState(admin.page, "signed out");
	await signIn(admin.context, ADMIN.key);
	await connectApp(admin.page);
	await admin.page.goto("/admin");
	await expect(admin.page).toHaveURL(CONSOLE);
});

test("the only owner lost everything: the server step lets them back in", async () => {
	const { context, page } = owner;
	const said = twoStepScript(
		"--reset",
		OWNER.steamId,
		"--reason",
		"lost phone"
	);
	expect(said).toContain("reset one root account");
	await expectState(page, "signed out");

	await signIn(context, OWNER.key);
	await expectState(page, "setup");
	await page.goto("/admin");
	await expect(
		heading(page, "Closed until you set up two-step sign-in")
	).toBeVisible();
	const fresh = await connectApp(page);
	expect(fresh.codes).not.toContain(ownerCodes[1]);
	await page.goto("/admin");
	await expect(page).toHaveURL(CONSOLE);
	await shoot(page, "14-owner-back-in");
});
