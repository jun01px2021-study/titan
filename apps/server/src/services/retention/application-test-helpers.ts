// What the suites of the staff application rule share: a run of that rule
// alone, and an application decided some days ago.
import { decidedApplicationRule } from "./application-rule";
import { type RuleOutcome, runRetention } from "./sweep";
import {
	daysAgo,
	insertApplication,
	insertTicket,
	type Player,
} from "./test-helpers";

/** Run only the application rule; its outcome. */
export async function sweepApplications(
	mode: "count" | "delete" = "delete"
): Promise<RuleOutcome | undefined> {
	const report = await runRetention({
		limits: { pauseMs: 0 },
		mode,
		rules: [decidedApplicationRule],
	});
	return "collections" in report ? report.collections[0] : undefined;
}

/** An application whose ticket was closed (decided) `decidedDays` ago. */
export async function decidedApplication(
	applicant: Player,
	decidedDays: number,
	ticket: Record<string, unknown> = {}
) {
	const ticketId = await insertTicket(applicant, {
		ref: { id: "moderator", type: "application" },
		updatedAt: daysAgo(decidedDays),
		...ticket,
	});
	const applicationId = await insertApplication(applicant, ticketId);
	return { applicationId, ticketId };
}
