// Staff applications, 366 days after they were decided, with their player
// votes and the support ticket each one points at (and that ticket's replies
// and report rows).
//
// What a decision is, and its date: ./application-decision. The ticket goes
// with the application, so it must have been quiet as long: its last write
// (`updatedAt`), its last reply and its `_id` are older than the cutoff, and
// so is the application's own `_id`. An open ticket does not keep an
// application whose decision is on record.
//
// An accepted Hero application is what gives the player the Hero level and
// title (../titles/role-levels.ts). Before it goes, the level is written to
// `role_levels`, where levels set by hand are kept, so the player keeps both
// and nothing of the application itself has to stay.
//
// Never deleted, whatever their age: undecided applications (new or
// reviewing, or no status and a ticket that is still open), applications
// whose ticket is missing, applications of held players, applications whose
// ticket names a held player, and applications whose ticket a payment or a
// sponsorship request also points at.
import { countedRoleLevel } from "@hype/contracts/role-levels";
import {
	mongoose,
	RoleLevelModel,
	SponsorshipRequestModel,
	StaffApplicationModel,
	StaffApplicationVoteModel,
	StartupOrderModel,
	SupportTicketModel,
	TICKET_STATUS,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { SITE_AUTHOR_ID } from "../support/people";
import {
	DECISION_PROJECTION,
	type Decision,
	type DecisionRow,
	decisionBefore,
} from "./application-decision";
import { notHeldPlayer } from "./hold-filters";
import { DECIDED_APPLICATION_RETENTION_DAYS } from "./periods";
import type {
	Filter,
	RemoveResult,
	RetentionRule,
	Row,
	RuleContext,
} from "./rule";
import {
	countTicketDependents,
	deleteTicketsWithDependents,
	idBefore,
	quietBefore,
	TICKET_TEXT_PROJECTION,
	type TicketRow,
	ticketsNamingHeld,
	ticketsPointedAtBy,
} from "./ticket-parts";

type Id = mongoose.Types.ObjectId;

interface ApplicationRow extends DecisionRow {
	position?: unknown;
	userId?: unknown;
}

const APPLICATION_PROJECTION = {
	...DECISION_PROJECTION,
	position: 1,
	userId: 1,
} as const;

/** Why the player has the level, for staff (/admin, role levels). */
export const KEPT_HERO_REASON =
	"Accepted Hero application, deleted after 12 months";

const applications = StaffApplicationModel.collection;
const roleLevels = RoleLevelModel.collection;
const tickets = SupportTicketModel.collection;
const users = UserModel.collection;
const votes = StaffApplicationVoteModel.collection;

const isId = (value: unknown): value is Id =>
	value instanceof mongoose.mongo.ObjectId;

const ticketIdsOf = (rows: readonly DecisionRow[]): Id[] =>
	rows.map((row) => row.ticketId).filter(isId);

const notHeldApplicant = ({ holds }: RuleContext): Filter =>
	notHeldPlayer(holds, { steamId: "steamId", users: ["userId"] });

/**
 * Tickets that may go with their application now: quiet since before the
 * cutoff, not a held player's, and pointed at by no payment or sponsorship
 * request.
 */
async function freeTicketFilter(ctx: RuleContext): Promise<Filter> {
	const pointedAt = await ticketsPointedAtBy([
		StartupOrderModel,
		SponsorshipRequestModel,
	]);
	return {
		$and: [
			quietBefore(ctx.cutoff),
			notHeldApplicant(ctx),
			{ _id: { $nin: pointedAt } },
		],
	};
}

/** Whether an application was decided, given the status of its free ticket. */
const isDecided = (decision: Decision, ticketStatus: unknown): boolean =>
	decision === "decided" ||
	(decision === "ticket" && ticketStatus === TICKET_STATUS.closed);

/** Ids of the applications in a batch that are undecided or not free to go. */
async function keepUndecided(rows: Row[], ctx: RuleContext) {
	const batch = rows as unknown as DecisionRow[];
	const found = (await tickets
		.find(
			{
				$and: [
					{ _id: { $in: ticketIdsOf(batch) } },
					await freeTicketFilter(ctx),
				],
			},
			{ projection: { ...TICKET_TEXT_PROJECTION, status: 1 } }
		)
		.toArray()) as unknown as (TicketRow & { status?: number })[];
	const naming = await ticketsNamingHeld(found, ctx);
	const free = new Map(
		found
			.filter((t) => !naming.has(String(t._id)))
			.map((t) => [String(t._id), t.status])
	);
	return new Set(
		batch
			.filter((row) => {
				const ticketId = String(row.ticketId);
				return !(
					free.has(ticketId) &&
					isDecided(decisionBefore(row, ctx.cutoff), free.get(ticketId))
				);
			})
			.map((row) => String(row._id))
	);
}

async function countDependents(ids: Id[]) {
	const rows = (await applications
		.find({ _id: { $in: ids } }, { projection: { ticketId: 1 } })
		.toArray()) as DecisionRow[];
	const ticketIds = ticketIdsOf(rows);
	const [voteCount, ticketCount, ticketDependents] = await Promise.all([
		votes.countDocuments({ applicationId: { $in: ids } }),
		tickets.countDocuments({ _id: { $in: ticketIds } }),
		countTicketDependents(ticketIds),
	]);
	return {
		staff_application_votes: voteCount,
		support_tickets: ticketCount,
		...ticketDependents,
	};
}

/**
 * Keep the level the accepted Hero applications in `doomed` give. A level
 * staff already set for the player stays as it is (it is never below this
 * one), and a deleted account gets no row: nothing would delete it again.
 */
async function keepHeroLevels(
	doomed: readonly ApplicationRow[],
	{ now }: RuleContext,
	session: mongoose.mongo.ClientSession
): Promise<void> {
	const heroes = doomed
		.filter((row) => row.position === "hero" && row.status === "accepted")
		.map((row) => row.userId)
		.filter(isId);
	if (heroes.length === 0) {
		return;
	}
	const accounts = await users
		.find({ _id: { $in: heroes } }, { projection: { _id: 1 }, session })
		.toArray();
	for (const { _id: userId } of accounts) {
		// biome-ignore lint/performance/noAwaitInLoops: writes of one transaction run one at a time
		await roleLevels.updateOne(
			{ role: "hero", userId },
			{
				$setOnInsert: {
					level: countedRoleLevel("hero", 1),
					reason: KEPT_HERO_REASON,
					setAt: now,
					setBy: SITE_AUTHOR_ID,
				},
			},
			{ session, upsert: true }
		);
	}
}

/**
 * One transaction: re-read which of `ids` still match, are still decided
 * before the cutoff and whose ticket is still quiet (staff may undo a
 * decision, a reply reopens the ticket), then keep the Hero levels they
 * give and delete their votes, the applications, and their tickets with
 * replies and report rows.
 */
async function removeApplications(
	ids: Id[],
	filter: Filter,
	ctx: RuleContext
): Promise<RemoveResult> {
	const ticketFilter = await freeTicketFilter(ctx);
	return withTransaction(async (session): Promise<RemoveResult> => {
		const rows = (await applications
			.find(
				{ $and: [{ _id: { $in: ids } }, filter] },
				{ projection: APPLICATION_PROJECTION, session }
			)
			.toArray()) as ApplicationRow[];
		const still = await tickets
			.find(
				{ $and: [{ _id: { $in: ticketIdsOf(rows) } }, ticketFilter] },
				{ projection: { status: 1 }, session }
			)
			.toArray();
		const free = new Map(still.map((t) => [String(t._id), t.status]));
		const doomed = rows.filter((row) => {
			const ticketId = String(row.ticketId);
			return (
				free.has(ticketId) &&
				isDecided(decisionBefore(row, ctx.cutoff), free.get(ticketId))
			);
		});
		if (doomed.length === 0) {
			return { deleted: 0, dependents: {} };
		}
		await keepHeroLevels(doomed, ctx, session);
		const applicationIds = doomed.map((row) => row._id);
		const deletedVotes = await votes.deleteMany(
			{ applicationId: { $in: applicationIds } },
			{ session }
		);
		const deleted = await applications.deleteMany(
			{ _id: { $in: applicationIds } },
			{ session }
		);
		const ticketCounts = await deleteTicketsWithDependents(
			ticketIdsOf(doomed),
			session
		);
		return {
			deleted: deleted.deletedCount,
			dependents: {
				staff_application_votes: deletedVotes.deletedCount,
				...ticketCounts,
			},
		};
	});
}

export const decidedApplicationRule: RetentionRule = {
	ageField: "_id",
	countDependents,
	dependents: [
		"staff_application_votes",
		"support_replies",
		"support_reports",
		"support_tickets",
	],
	days: DECIDED_APPLICATION_RETENTION_DAYS,
	expired: (cutoff) => ({ _id: { $lt: idBefore(cutoff) } }),
	keep: keepUndecided,
	model: StaffApplicationModel,
	notHeld: notHeldApplicant,
	projection: DECISION_PROJECTION,
	remove: removeApplications,
	writes: ["role_levels"],
};
