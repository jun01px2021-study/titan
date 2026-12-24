// Who of staff read a reported private, guild or group message (#249, #1964):
// one line in the staff log per report opened, so reading players' messages
// always leaves a trace.
import { ServerLogModel } from "@hype/db";

import { logStaffAction } from "../admin/logs";
import type { Actor } from "./tickets";

/** Opening the same message again this soon is one visit, not two. */
const VISIT_MS = 10 * 60 * 1000;

/** The reports on messages only players of a conversation can read. */
const KINDS = new Map([
	["group_message", "group"],
	["private_message", "private"],
]);

/** Call before the report is answered: without the line there is no reading. */
export async function noteMessageRead(
	actor: Actor,
	report: number,
	about: { id: string; type: string } | null
): Promise<void> {
	const kind = about && KINDS.get(about.type);
	if (!kind) {
		return;
	}
	const target = `${about.type}:${about.id}`;
	const lately = await ServerLogModel.exists({
		actorId: actor.userId,
		createdAt: { $gt: new Date(Date.now() - VISIT_MS) },
		target,
	});
	if (lately) {
		return;
	}
	await logStaffAction(
		{ id: actor.userId, name: actor.name, steamId: actor.steamId },
		`read the reported ${kind} message in report #${report}`,
		{ on: { target } }
	);
}
