// The map poll of the Titan Family Photo (#385): maps drawn at random from the
// ones the photo server plays, then knock-out rounds as normal votes on the
// Voting Board. Run by the `family-photo` job; every step happens once, also
// when two instances run it at the same time.
import {
	EventModel,
	FamilyPhotoModel,
	mongoose,
	UserModel,
	VoteModel,
	VoteOptionModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { absoluteSiteUrl } from "../../../lib/site";
import { loadRotations } from "../../servers/rotations";
import { announceLater } from "../../vote-notices/announce";
import { tallyRowsByVote } from "../../workshop/vote-queries";
import { summarizeTally } from "../../workshop/vote-rules";
import { POLL_ENDS_MS, POLL_LEAST_MS, POLL_OPENS_MS } from "./dates";
import { drawMaps, nextSize, ranked, roundEnd, roundsLeft } from "./poll-rules";
import {
	comingPhotos,
	type Id,
	type PhotoDoc,
	photoServer,
	type RoundDoc,
	type Session,
} from "./runs";

/** Missions are played, not posed on. */
const MISSION_MAP = /^mvm_/i;

/** The maps the photo server plays that a poll can draw from. */
export async function pollMaps(serverId: Id): Promise<string[]> {
	const rotation = (await loadRotations()).get(String(serverId));
	const maps = (rotation?.groups ?? []).flatMap((group) => group.maps);
	return [...new Set(maps)].filter((map) => !MISSION_MAP.test(map));
}

function voteText(photo: PhotoDoc, maps: readonly string[]) {
	const round = photo.rounds.length + 1;
	const last = photo.rounds.length + roundsLeft(maps.length);
	const goOn = nextSize(maps.length);
	const next =
		goOn === 0
			? "This is the last round: the map with the most votes is the one."
			: `The ${goOn} maps with the most votes go on to the next round.`;
	return {
		description: `Where do we take the [Titan Family Photo](${absoluteSiteUrl(`/events/${photo.eventIds[0]}`)}) this time? ${next}`,
		title: `Titan Family Photo: pick the map, round ${round} of ${last}`,
	};
}

/** Opens the next round. False when another run of the job was first. */
async function openRound(
	photo: PhotoDoc,
	maps: string[],
	hostId: Id,
	now: Date
): Promise<boolean> {
	const pollEnd = new Date(photo.startAt.getTime() - POLL_ENDS_MS);
	const endsAt = roundEnd(now, pollEnd, maps.length);
	const host = await UserModel.findById(hostId).select("steamId").lean();
	const voteId = new mongoose.Types.ObjectId();
	return await withTransaction(async (session) => {
		const { modifiedCount } = await FamilyPhotoModel.updateOne(
			{
				_id: photo._id,
				cancelledAt: null,
				rounds: { $size: photo.rounds.length },
			},
			{ $push: { rounds: { endsAt, maps, voteId } } },
			{ session }
		);
		if (modifiedCount === 0) {
			return false;
		}
		await VoteModel.create(
			[
				{
					...voteText(photo, maps),
					_id: voteId,
					endsAt,
					official: true,
					steamId: host?.steamId ?? undefined,
					tags: ["family-photo"],
					userId: hostId,
				},
			],
			{ session }
		);
		await VoteOptionModel.insertMany(
			maps.map((text, position) => ({ position, text, voteId })),
			{ session }
		);
		await announceLater("vote", voteId, session);
		return true;
	});
}

/** Votes per map of a round, in the order of its maps. */
async function countVotes({ maps, voteId }: RoundDoc): Promise<number[]> {
	const [options, rows] = await Promise.all([
		VoteOptionModel.find({ voteId }).select("position text").lean(),
		tallyRowsByVote([voteId]),
	]);
	const refs = options.map((option) => ({
		id: String(option._id),
		position: option.position ?? 0,
		text: option.text,
	}));
	const { counts } = summarizeTally(refs, rows.get(String(voteId)) ?? []);
	return maps.map((map) => {
		const option = refs.find(({ text }) => text === map);
		return (option && counts.get(option.id)?.count) ?? 0;
	});
}

async function writeOnEvents(
	photo: PhotoDoc,
	line: string,
	session: Session
): Promise<void> {
	const events = await EventModel.find({ _id: { $in: photo.eventIds } })
		.select("description")
		.session(session)
		.lean();
	await EventModel.bulkWrite(
		events.map(({ _id, description }) => ({
			updateOne: {
				filter: { _id },
				update: { $set: { description: `${description}\n\n${line}` } },
			},
		})),
		{ session }
	);
}

/** Keeps the count of the round that ended, and the map when it was the last. */
async function closeRound(
	photo: PhotoDoc,
	round: RoundDoc,
	votes: number[]
): Promise<PhotoDoc | null> {
	const index = photo.rounds.length - 1;
	const rounds = [...photo.rounds.slice(0, index), { ...round, votes }];
	const map =
		nextSize(round.maps.length) === 0 ? (ranked(rounds)[0] ?? null) : null;
	return await withTransaction(async (session) => {
		const { modifiedCount } = await FamilyPhotoModel.updateOne(
			{
				_id: photo._id,
				cancelledAt: null,
				map: null,
				rounds: { $size: photo.rounds.length },
				[`rounds.${index}.votes`]: { $size: 0 },
			},
			{ $set: { map, [`rounds.${index}.votes`]: votes } },
			{ session }
		);
		if (modifiedCount === 0) {
			return null;
		}
		if (map) {
			const page = absoluteSiteUrl(`/forum/votes/${round.voteId}`);
			await writeOnEvents(
				photo,
				`The map is **${map}**, picked in [the last vote](${page}).`,
				session
			);
		}
		return { ...photo, map, rounds };
	});
}

/** The next step of one weekend's poll, when there is one. */
async function tendPoll(photo: PhotoDoc, now: Date): Promise<string | null> {
	const left = photo.startAt.getTime() - now.getTime();
	if (photo.map || left <= 0) {
		return null;
	}
	const last = photo.rounds.at(-1);
	if (last && last.endsAt > now) {
		return null;
	}
	const server = await photoServer();
	if (!last) {
		if (!server || left > POLL_OPENS_MS || left < POLL_LEAST_MS) {
			return null;
		}
		const maps = drawMaps(await pollMaps(server.serverId));
		return maps.length > 1 && (await openRound(photo, maps, server.hostId, now))
			? "opened"
			: null;
	}
	// A run that stopped between the two steps goes on with the second one.
	const counted = last.votes.length > 0;
	const played = counted
		? photo
		: await closeRound(photo, last, await countVotes(last));
	if (!played) {
		return null;
	}
	if (played.map) {
		return "decided";
	}
	const maps = ranked(played.rounds).slice(0, nextSize(last.maps.length));
	return server && (await openRound(played, maps, server.hostId, now))
		? "opened"
		: null;
}

/** Opens and closes the rounds that are due. */
export async function tendPolls(now = new Date()) {
	const stats = { decided: 0, opened: 0 };
	for (const photo of await comingPhotos(now)) {
		// biome-ignore lint/performance/noAwaitInLoops: one weekend after the other
		const step = await tendPoll(photo, now);
		if (step === "decided") {
			stats.decided += 1;
		} else if (step === "opened") {
			stats.opened += 1;
		}
	}
	return stats;
}
