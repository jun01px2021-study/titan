// Deciding a ban appeal (/admin/ban-appeals, #1629). A decision changes the ban
// in the same step: accepting lifts it, shortening moves its end, denying
// keeps it. Who may take one alone follows the rules of lifting a ban
// (./ban-unban.ts, ./ban-appeal-powers.ts): anyone else opens the staff vote,
// and the vote decides the appeal (./ban-reviews.ts).
import type {
	BanAppealDecideInput,
	BanAppealDecideResponse,
	BanAppealOutcome,
} from "@hype/contracts/admin-ban-appeals";
import { isOpenBanAppeal } from "@hype/contracts/ban-appeal";
import { BanReviewModel, type mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { adminXpForAppeal } from "../admin-xp/hooks-bans";
import {
	APPEAL_DENIED_TEXT,
	type AppealMail,
	mailAppealDecision,
	postAppealDecision,
} from "../support/ban-appeal-decision";
import { type AppealRow, adminAppealHref } from "../support/ban-appeal-store";
import {
	type AppealStaff,
	appealPowers,
	appealTarget,
	hasOthersBans,
	viewerOf,
} from "./ban-appeal-powers";
import { getBanAppeal, loadAppeal } from "./ban-appeals";
import { resyncBans, shortenActiveBans } from "./ban-lift";
import {
	activeBanRows,
	findOpenReview,
	type ReviewCase,
	reviewAppeal,
	voidOpenReview,
} from "./ban-review-cases";
import { activeStaff, notifyEach } from "./ban-review-notify";
import {
	type AfterDecision,
	runAfterDecision,
	settleBanReview,
} from "./ban-reviews";
import { requestUnban } from "./ban-unban";
import { AdminError } from "./errors";
import { logStaffAction } from "./logs";

type Session = mongoose.ClientSession;

const END_DATE = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	hour: "2-digit",
	hour12: false,
	minute: "2-digit",
	month: "long",
	timeZone: "UTC",
	year: "numeric",
});

const shortenedText = (endsAt: Date): string =>
	`Staff reviewed your appeal and shortened your ban. It now ends on ${END_DATE.format(endsAt)} UTC.`;

interface DecisionContext {
	actor: AppealStaff;
	appeal: AppealRow;
	input: BanAppealDecideInput;
	now: Date;
	/** Some of the player's bans were given by someone else. */
	others: boolean;
	session: Session;
	/** The staff vote running on the player. */
	vote: ReviewCase | null;
}

type Plan =
	| { kind: "ended"; mail: AppealMail | null; resync: boolean; xp: boolean }
	| { kind: "pending" }
	| { kind: "settled"; after: AfterDecision }
	/** Nothing written yet: lift the ban the usual way, which accepts it. */
	| { kind: "unban" };

/** Root decides over the vote that runs: the vote's own end answers the appeal. */
async function endVoteAsRoot(
	ctx: DecisionContext,
	vote: ReviewCase,
	outcome: "lifted" | "upheld"
): Promise<Plan> {
	return {
		after: await settleBanReview(
			vote,
			{
				by: ctx.actor,
				falseBan: ctx.input.falseBan === true,
				note: ctx.input.reason,
				outcome,
				override: true,
			},
			ctx.now,
			ctx.session
		),
		kind: "settled",
	};
}

async function accept(ctx: DecisionContext): Promise<Plan> {
	const { actor, appeal, now, session, vote } = ctx;
	if (actor.root && vote) {
		return await endVoteAsRoot(ctx, vote, "lifted");
	}
	if (actor.root || !ctx.others) {
		return { kind: "unban" };
	}
	const target = appealTarget(appeal);
	await reviewAppeal(
		{ message: appeal.message, target, ticketNumber: appeal.number },
		now,
		session
	);
	await logStaffAction(
		actor,
		`asked staff to vote on ban appeal #${appeal.number} of ${target.label} (${ctx.input.reason})`,
		{ session }
	);
	return { kind: "pending" };
}

async function deny(ctx: DecisionContext): Promise<Plan> {
	const { actor, appeal, now, session, vote } = ctx;
	if (vote) {
		return await endVoteAsRoot(ctx, vote, "upheld");
	}
	await logStaffAction(
		actor,
		`denied ban appeal #${appeal.number} of ${appealTarget(appeal).label} (${ctx.input.reason})`,
		{ session }
	);
	const mail = await postAppealDecision(
		{ number: appeal.number },
		{
			byId: actor.id,
			message: APPEAL_DENIED_TEXT,
			note: ctx.input.reason,
			outcome: "denied",
		},
		now,
		session
	);
	return { kind: "ended", mail, resync: false, xp: true };
}

async function shorten(ctx: DecisionContext): Promise<Plan> {
	const { actor, appeal, input, now, session } = ctx;
	const target = appealTarget(appeal);
	const endsAt = new Date(now.getTime() + (input.endsInMinutes ?? 0) * 60_000);
	const ends = `${END_DATE.format(endsAt)} UTC`;
	const changed = target.steamId
		? await shortenActiveBans(
				{ endsAt, target: { id: target.id, steamId: target.steamId } },
				now,
				session
			)
		: 0;
	if (changed === 0) {
		throw new AdminError(
			409,
			"NOT_SHORTER",
			"The ban already ends before that."
		);
	}
	await voidOpenReview(
		target.id,
		`${actor.name} shortened the ban on appeal: it ends on ${ends}.`,
		now,
		session
	);
	await logStaffAction(
		actor,
		`shortened the ban of ${target.label} on appeal #${appeal.number}: it ends on ${ends} (${input.reason})`,
		{ session }
	);
	if (ctx.others) {
		await notifyEach(
			(await activeStaff(session)).map((s) => s.id),
			{
				href: adminAppealHref(appeal.number),
				message: `${actor.name} (root) shortened ${target.label}'s ban without a staff vote: ${input.reason}`,
				title: "Ban shortened by root",
				type: "ban-review.root-shorten",
			},
			session,
			actor.id
		);
	}
	const mail = await postAppealDecision(
		{ number: appeal.number },
		{
			byId: actor.id,
			message: shortenedText(endsAt),
			note: input.reason,
			outcome: "shortened",
		},
		now,
		session
	);
	return { kind: "ended", mail, resync: true, xp: ctx.others };
}

const DECIDE = { accepted: accept, denied: deny, shortened: shorten } as const;
const POWER = {
	accepted: "accept",
	denied: "deny",
	shortened: "shorten",
} as const satisfies Record<BanAppealOutcome, string>;

/** POST /api/admin/ban-appeals/:number/decide */
export async function decideBanAppeal(
	actor: AppealStaff,
	number: number,
	input: BanAppealDecideInput,
	now = new Date()
): Promise<BanAppealDecideResponse> {
	const { appeal, plan } = await withTransaction(async (session) => {
		const row = await loadAppeal(number, session);
		const bans = row.steamId
			? await activeBanRows(row.steamId, now, session)
			: [];
		const vote = await findOpenReview(row.userId, session);
		const power = appealPowers(
			{
				bans,
				open: isOpenBanAppeal(row.status),
				userId: row.userId,
				voteOpen: vote !== null,
			},
			viewerOf(actor)
		)[POWER[input.outcome]];
		if (!power.ok) {
			throw new AdminError(
				409,
				"DECISION_NOT_ALLOWED",
				power.text ?? "You can't decide this appeal."
			);
		}
		if (vote && vote.ticketNumber !== number) {
			// The vote answers the appeal it is linked to: this one.
			await BanReviewModel.updateOne(
				{ _id: vote._id },
				{ $set: { ticketNumber: number } },
				{ session }
			);
			vote.ticketNumber = number;
		}
		const result: Plan = await DECIDE[input.outcome]({
			actor,
			appeal: row,
			input,
			now,
			others: hasOthersBans(bans, actor.id),
			session,
			vote,
		});
		return { appeal: row, plan: result };
	});
	await afterDecision(actor, appeal, plan, input, now);
	return {
		appeal: await getBanAppeal(number, viewerOf(actor), now),
		pending: plan.kind === "pending",
	};
}

/** After the commit: servers, mail and admin XP. */
async function afterDecision(
	actor: AppealStaff,
	appeal: AppealRow,
	plan: Plan,
	input: BanAppealDecideInput,
	now: Date
): Promise<void> {
	if (plan.kind === "unban") {
		await requestUnban(
			actor,
			{ reason: input.reason, target: appealTarget(appeal) },
			now
		);
		return;
	}
	if (plan.kind === "settled") {
		await runAfterDecision(plan.after, now);
		return;
	}
	if (plan.kind === "pending") {
		return;
	}
	if (plan.resync) {
		await resyncBans(appeal.steamId ?? null, now);
	}
	if (plan.xp) {
		await adminXpForAppeal({
			at: now,
			caseId: String(appeal._id),
			deciderId: actor.id,
			outcome: input.outcome === "shortened" ? "shortened" : "upheld",
			player: {
				name: appealTarget(appeal).label,
				steamId: appeal.steamId ?? null,
				userId: appeal.userId,
			},
			voterIds: [],
		});
	}
	if (plan.mail) {
		mailAppealDecision(plan.mail);
	}
}
