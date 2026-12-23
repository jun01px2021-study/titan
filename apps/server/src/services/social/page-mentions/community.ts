// Guilds, events and Workshop submissions in a text (#1757), as their own
// pages show them: a deleted one, or an event still waiting for staff, is not
// available.
import { plainText } from "@hype/contracts/colour-codes";
import { guildSeats } from "@hype/contracts/guilds-rules";
import {
	EventModel,
	GuildModel,
	type mongoose,
	WorkshopSubmissionModel,
} from "@hype/db";

import { VISIBLE } from "../../events/access";
import { effectiveEnd, isLive } from "../../events/schedule";
import {
	cardOf,
	count,
	type PageBody,
	type PageSource,
	searchIn,
} from "./source";

type Id = mongoose.Types.ObjectId;

const JOIN_WORDS: Readonly<Record<string, string>> = {
	invite: "Invite only",
	open: "Anyone can join",
	request: "Ask to join",
};

interface GuildRow {
	joinMode?: string | null;
	memberCount?: number | null;
	name: string;
	seats?: number | null;
	tag: string;
}

export const guildPages: PageSource = {
	cards: async (refs) => {
		const rows = await GuildModel.find({
			tag: { $in: refs.map((ref) => ref.toUpperCase()) },
		})
			.select({ joinMode: 1, memberCount: 1, name: 1, seats: 1, tag: 1 })
			.lean<GuildRow[]>();
		return new Map(
			rows.map((row): [string, PageBody] => {
				const join = JOIN_WORDS[row.joinMode ?? ""];
				return [
					row.tag.toLowerCase(),
					cardOf({
						facts: [
							{ label: "Tag", value: row.tag },
							{
								label: "Members",
								value: `${count(row.memberCount ?? 0)} of ${count(guildSeats(row.seats))}`,
							},
							...(join ? [{ label: "Joining", value: join }] : []),
						],
						title: plainText(row.name),
					}),
				];
			})
		);
	},
	search: searchIn("guild", "guilds"),
};

interface EventRow {
	_id: Id;
	banner?: string | null;
	canRegister?: boolean | null;
	endAt: Date | null;
	rsvpCounts?: { yes?: number | null } | null;
	startAt: Date;
	title: string;
}

/** What the card of an event counts down to, and how it stands without that. */
function eventState(
	row: EventRow,
	now: Date
): { status: string; time: PageBody["time"] } {
	if (row.startAt.getTime() > now.getTime()) {
		return {
			status: "",
			time: { at: row.startAt.toISOString(), label: "Starts" },
		};
	}
	return isLive(row, now)
		? {
				status: "On now",
				time: { at: effectiveEnd(row).toISOString(), label: "Ends" },
			}
		: { status: "Ended", time: null };
}

function eventBody(row: EventRow, now: Date): PageBody {
	const { status, time } = eventState(row, now);
	return cardOf({
		facts: [
			...(status ? [{ label: "Status", value: status }] : []),
			...(row.canRegister
				? [{ label: "Going", value: count(row.rsvpCounts?.yes ?? 0) }]
				: []),
		],
		image: row.banner || null,
		time,
		title: plainText(row.title),
	});
}

export const eventPages: PageSource = {
	cards: async (refs) => {
		const now = new Date();
		const rows = await EventModel.find({ _id: { $in: refs }, ...VISIBLE })
			.select({
				banner: 1,
				canRegister: 1,
				endAt: 1,
				rsvpCounts: 1,
				startAt: 1,
				title: 1,
			})
			.lean<EventRow[]>();
		return new Map(rows.map((row) => [String(row._id), eventBody(row, now)]));
	},
	search: searchIn("event", "events"),
};

const RESULT_WORDS: Readonly<Record<string, string>> = {
	accepted: "Accepted",
	changes: "Changes asked for",
	closed: "Closed",
	closed_mod: "Closed",
	pending: "In review",
};

interface WorkshopRow {
	_id: Id;
	ratingNo?: number | null;
	ratingYes?: number | null;
	result?: string | null;
	thumbnail?: string | null;
	title: string;
	type?: string | null;
	views?: number | null;
}

function workshopBody(row: WorkshopRow): PageBody {
	const status = RESULT_WORDS[row.result ?? "pending"];
	const [yes, no] = [row.ratingYes ?? 0, row.ratingNo ?? 0];
	return cardOf({
		facts: [
			...(row.type ? [{ label: "Type", value: row.type }] : []),
			...(status ? [{ label: "Status", value: status }] : []),
			...(yes + no > 0
				? [{ label: "Votes", value: `${count(yes)} yes, ${count(no)} no` }]
				: []),
			{ label: "Views", value: count(row.views ?? 0) },
		],
		image: row.thumbnail || null,
		title: plainText(row.title),
	});
}

export const workshopPages: PageSource = {
	cards: async (refs) => {
		const rows = await WorkshopSubmissionModel.find({
			_id: { $in: refs },
			deleted: { $in: [false, null] },
		})
			.select({
				ratingNo: 1,
				ratingYes: 1,
				result: 1,
				thumbnail: 1,
				title: 1,
				type: 1,
				views: 1,
			})
			.lean<WorkshopRow[]>();
		return new Map(rows.map((row) => [String(row._id), workshopBody(row)]));
	},
	search: searchIn("workshop", "workshop"),
};
