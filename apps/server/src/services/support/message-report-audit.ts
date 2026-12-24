// Who of staff read a reported private message (#249): one line in the staff
// log per report opened, so reading players' messages always leaves a trace.
import { ServerLogModel } from "@hype/db";

import { logStaffAction } from "../admin/logs";
import type { Actor } from "./tickets";

/** Opening the same message again this soon is one visit, not two. */
const VISIT_MS = 10 * 60 * 1000;

/** Call before the report is answered: without the line there is no reading. */
export async function noteMessageRead(
	actor: Actor,
	report: number,
	about: { id: string; type: string } | null
): Promise<void> {
	if (about?.type !== "private_message") {
		return;
	}
	const target = `private_message:${about.id}`;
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
		`read the reported private message in report #${report}`,
		{ on: { target } }
	);
}
