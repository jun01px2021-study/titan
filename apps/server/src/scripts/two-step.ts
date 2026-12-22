/**
 * Staff two-step sign-in (#484): the switch, and the way back in when a phone
 * is lost and nobody on the site can help (docs/ops/two-step-sign-in.md).
 *   bun run --cwd apps/server two-step                      status, changes nothing
 *   bun run --cwd apps/server two-step --start [--days 3]   start the notice
 *   bun run --cwd apps/server two-step --enforce-at <date>  move the deadline ("now" works)
 *   bun run --cwd apps/server two-step --off                switch the rule off
 *   bun run --cwd apps/server two-step --reset <SteamID64> --reason "lost phone"
 * On the server it runs in a container of its own, never inside the running
 * API container: that one has no memory to spare, and going over its limit
 * stops the site (docs/ops/two-step-sign-in.md has the command).
 * Everything but the status is a dry run without --write. Prints counts and
 * roles, never names or SteamIDs. API servers follow within 30 seconds.
 */
import { parseArgs } from "node:util";

import { TWO_STEP_NOTICE_DAYS } from "@hype/contracts/two-step";
import { createDb, mongoose } from "@hype/db";
import { describeMongoUrl } from "@hype/db/lib/mongo-url";

import { ENV } from "../env.server";
import {
	findStaff,
	resetOnServer,
	rolloutStatus,
	setEnforceAt,
	startNotice,
	switchOff,
} from "../services/two-step/rollout";

const { values } = parseArgs({
	options: {
		days: { type: "string" },
		"enforce-at": { type: "string" },
		off: { type: "boolean" },
		reason: { type: "string" },
		reset: { type: "string" },
		start: { type: "boolean" },
		write: { type: "boolean" },
	},
});
const write = values.write === true;
const say = (line: string) => console.log(`two-step: ${line}`);

function daysOf(): number {
	const days = Number(values.days ?? TWO_STEP_NOTICE_DAYS);
	if (!(Number.isFinite(days) && days > 0 && days <= 30)) {
		throw new Error("--days must be between 0 and 30");
	}
	return days;
}

function dateOf(text: string): Date {
	const date = text === "now" ? new Date() : new Date(text);
	if (Number.isNaN(date.getTime())) {
		throw new Error("--enforce-at must be a date or now");
	}
	return date;
}

async function printStatus(): Promise<void> {
	const { enforceAt, noticeFor, ownersEnding, staff } = await rolloutStatus();
	if (enforceAt) {
		const past = enforceAt.getTime() <= Date.now();
		say(
			`the rule is on, needed from ${enforceAt.toISOString()} (${past ? "in force" : "notice time"}), notice for ${noticeFor} people`
		);
	} else {
		say("the rule is off: nothing is asked of anybody");
	}
	for (const role of ["root", "admin", "mod"]) {
		const people = staff.filter((person) => person.role === role);
		const done = people.filter((person) => person.hasTwoStep).length;
		say(`${role}: ${done} of ${people.length} have a second step`);
		if (role === "root" && done === 0) {
			say(
				"no owner has a second step yet: an owner who misses the deadline needs --reset here"
			);
		}
	}
	say(`${ownersEnding} owner roles end on a date`);
}

async function start(): Promise<void> {
	const days = daysOf();
	if (!write) {
		say(`would start a notice of ${days} days`);
		return;
	}
	const { enforceAt, told } = await startNotice({ days });
	say(`notice started until ${enforceAt.toISOString()}, told ${told}`);
}

async function moveDeadline(text: string): Promise<void> {
	const date = dateOf(text);
	if (write) {
		await setEnforceAt(date);
	}
	say(`${write ? "" : "would be "}needed from ${date.toISOString()}`);
}

async function off(): Promise<void> {
	if (!write) {
		say("would switch the rule off for everyone");
		return;
	}
	say((await switchOff()) ? "switched off" : "was off already");
}

async function reset(steamId: string): Promise<void> {
	const reason = values.reason?.trim();
	if (!reason) {
		throw new Error("--reset needs --reason, it goes in the staff log");
	}
	const person = await findStaff(steamId);
	if (!write) {
		say(
			`would reset one ${person.role} account (second step set up: ${person.hasTwoStep ? "yes" : "no"})`
		);
		return;
	}
	const { sessions } = await resetOnServer(steamId, reason);
	say(`reset one ${person.role} account, ${sessions} sessions signed out`);
}

async function run(): Promise<void> {
	const picked = [
		values.start,
		values["enforce-at"] !== undefined,
		values.off,
		values.reset !== undefined,
	].filter(Boolean);
	if (picked.length > 1) {
		throw new Error("Pick one of --start, --enforce-at, --off, --reset");
	}
	if (values.start) {
		await start();
	} else if (values["enforce-at"] !== undefined) {
		await moveDeadline(values["enforce-at"]);
	} else if (values.off) {
		await off();
	} else if (values.reset !== undefined) {
		await reset(values.reset);
	}
	await printStatus();
}

say(
	`target ${describeMongoUrl(ENV.DATABASE_URL)}${write ? "" : " (dry run, nothing is written)"}`
);
await createDb(ENV, {
	appName: "hype-two-step",
	autoCreate: false,
	autoIndex: false,
});
let code = 0;
try {
	await run();
} catch (error) {
	say(error instanceof Error ? error.message : String(error));
	code = 1;
}
await mongoose.disconnect();
process.exit(code);
