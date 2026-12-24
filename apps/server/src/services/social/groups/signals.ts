// Who is in a guild or group chat now, and the row that tells them something
// changed (#1964). The live stream reads the audience off that row and knows
// nobody else (services/live/topic-routes.ts), so a player taken out hears
// one last "changed" and nothing after it. A row holds ids only.
import {
	type GroupChatKind,
	GroupChatMemberModel,
	GroupSignalModel,
	GuildMemberModel,
	type mongoose,
} from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

/** Everybody in the chat now. A guild chat asks the guild, never the chat. */
export async function memberIdsOf(
	chat: { _id: ObjectId; kind: GroupChatKind },
	session?: Session
): Promise<ObjectId[]> {
	const options = session ? { session } : {};
	const rows =
		chat.kind === "guild"
			? await GuildMemberModel.find(
					{ guildId: chat._id },
					{ userId: 1 },
					options
				).lean<{ userId: ObjectId }[]>()
			: await GroupChatMemberModel.find(
					{ chatId: chat._id, kind: "group" },
					{ userId: 1 },
					options
				).lean<{ userId: ObjectId }[]>();
	return rows.map((row) => row.userId);
}

/** Tells `audience` that the chat changed. Part of the change's transaction. */
export async function signalChanged(
	chatId: ObjectId,
	audience: readonly ObjectId[],
	session: Session
): Promise<void> {
	if (audience.length === 0) {
		return;
	}
	await GroupSignalModel.create(
		[
			{
				audience: [...audience],
				chatId,
				createdAt: new Date(),
				kind: "changed",
			},
		],
		{ session }
	);
}

/** Tells everybody in the chat now, and `also` (a player just taken out). */
export async function signalMembers(
	chat: { _id: ObjectId; kind: GroupChatKind },
	session: Session,
	also: readonly ObjectId[] = []
): Promise<void> {
	const members = await memberIdsOf(chat, session);
	const inside = new Set(members.map(String));
	await signalChanged(
		chat._id,
		[...members, ...also.filter((id) => !inside.has(String(id)))],
		session
	);
}
