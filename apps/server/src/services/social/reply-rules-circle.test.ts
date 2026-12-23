// Friends and Guild as "who can reply and quote" (#1752): both are read when
// the reply is sent, so ending the friendship or leaving the guild ends it.
import { beforeEach, describe, expect, test } from "bun:test";
import { GUILD_COLORS, GUILD_EMBLEMS } from "@hype/contracts/guilds-limits";
import { FollowModel, GuildMemberModel, GuildModel, PostModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { listCommentsPage } from "./comment-list";
import { addComment } from "./comments";
import { createPost, serializePosts, setPostOptions } from "./posts";

setupTestDb("reply-rules-circle");
beforeEach(clearTestDatabase);

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});
type Player = Awaited<ReturnType<typeof viewer>>;

const follow = (follower: Player, followee: Player) =>
	FollowModel.create({
		followeeId: followee.userId,
		followerId: follower.userId,
	});

const guildWith = async (tag: string, owner: Player, ...members: Player[]) => {
	const guild = await GuildModel.create({
		color: GUILD_COLORS[0],
		emblem: GUILD_EMBLEMS[0],
		name: `Guild ${tag}`,
		nameKey: `guild ${tag.toLowerCase()}`,
		ownerId: owner.userId,
		tag,
	});
	await GuildMemberModel.create(
		[owner, ...members].map((member) => ({
			guildId: guild._id,
			steamId: member.steamId,
			userId: member.userId,
		}))
	);
};

/** The post's own word on "may reply and quote", as every feed carries it. */
const mayReplyAndQuote = async (postId: string, who: Player) => {
	const row = await PostModel.findById(postId).lean();
	const [post] = await serializePosts([row as never], who);
	return post?.canReply;
};

const refused = async (postId: string, who: Player, message: string) => {
	await expect(addComment(who, postId, "let me in")).rejects.toMatchObject({
		code: "REPLY_LIMITED",
		message,
		status: 403,
	});
	expect(await mayReplyAndQuote(postId, who)).toBe(false);
};

const accepted = async (postId: string, who: Player, text: string) => {
	expect(await mayReplyAndQuote(postId, who)).toBe(true);
	await addComment(who, postId, text);
};

describe("friends", () => {
	test("a friend gets in, a follow one way does not, an ended friendship ends it", async () => {
		const author = await viewer("fr-op");
		const friend = await viewer("fr-friend");
		const fan = await viewer("fr-fan");
		const followed = await viewer("fr-followed");
		await follow(author, friend);
		await follow(friend, author);
		await follow(fan, author);
		await follow(author, followed);
		const { postId } = await createPost(author, "friends", undefined, {
			replyAudience: "friends",
		});
		await accepted(postId, friend, "a friend");
		await accepted(postId, author, "the author always can");
		await refused(postId, fan, "Friends can reply");
		await refused(postId, followed, "Friends can reply");
		await FollowModel.deleteOne({
			followeeId: friend.userId,
			followerId: author.userId,
		});
		await refused(postId, friend, "Friends can reply");
	});
});

describe("guild", () => {
	test("a member gets in; a former member, another guild and no guild do not", async () => {
		const author = await viewer("gu-op");
		const member = await viewer("gu-member");
		const rival = await viewer("gu-rival");
		const loner = await viewer("gu-loner");
		await guildWith("AAA", author, member);
		await guildWith("BBB", rival);
		const { postId } = await createPost(author, "guild", undefined, {
			replyAudience: "guild",
		});
		const reason = "Members of Guild AAA can reply";
		await accepted(postId, member, "a member");
		await accepted(postId, author, "the author always can");
		await refused(postId, rival, reason);
		await refused(postId, loner, reason);
		expect((await listCommentsPage(postId, loner)).rules).toMatchObject({
			canReply: false,
			replyAudience: "guild",
			replyGuild: "Guild AAA",
		});
		await GuildMemberModel.deleteOne({ userId: member.userId });
		await refused(postId, member, reason);
	});

	test("once the author left, only the author replies", async () => {
		const author = await viewer("left-op");
		const member = await viewer("left-member");
		const loner = await viewer("left-loner");
		await guildWith("CCC", member, author);
		const { postId } = await createPost(author, "guild", undefined, {
			replyAudience: "guild",
		});
		await GuildMemberModel.deleteOne({ userId: author.userId });
		const reason = "Members of the author's guild can reply";
		await refused(postId, member, reason);
		await refused(postId, loner, reason);
		await accepted(postId, author, "still mine");
		// The rest of the options can still change.
		await setPostOptions(author, postId, {
			approveReplies: true,
			replyAudience: "guild",
		});
	});

	test("only a player in a guild can pick it, on a new post and later", async () => {
		const loner = await viewer("pick-loner");
		const refusal = { code: "NOT_IN_GUILD", status: 400 };
		await expect(
			createPost(loner, "no guild", undefined, { replyAudience: "guild" })
		).rejects.toMatchObject(refusal);
		const { postId } = await createPost(loner, "change me");
		await expect(
			setPostOptions(loner, postId, { replyAudience: "guild" })
		).rejects.toMatchObject(refusal);
		await guildWith("DDD", loner);
		await setPostOptions(loner, postId, { replyAudience: "guild" });
		const row = await PostModel.findById(postId).lean();
		expect(row?.replyAudience).toBe("guild");
	});
});
