// @mention notifications (#770): each mentioned player hears once, never the
// author, never someone who may not read it, and an edit tells only players
// it newly mentions.
import { beforeEach, describe, expect, test } from "bun:test";
import { mentionToken } from "@hype/contracts/mentions";
import { mongoose, NotificationModel, ProfileModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { player } from "../farm/test-helpers";
import { addComment } from "./comments";
import { notifyMentions } from "./notify";
import { editPost } from "./post-edit";
import { createPost } from "./posts";

setupTestDb("mention-notify");
beforeEach(clearTestDatabase);

const viewer = async (name: string) => ({
	...(await player()),
	name,
	role: "user",
});

const mentionsOf = (who: { id: string }) =>
	NotificationModel.find({
		recipientId: new mongoose.Types.ObjectId(who.id),
		type: "social.mention",
	}).lean();

describe("mention notifications", () => {
	test("one per player, whether picked or typed, and never the author", async () => {
		const author = await viewer("mn-author");
		const friend = await viewer("mn-friend");
		await ProfileModel.updateOne(
			{ userId: friend.userId },
			{ username: "mn_friend" }
		);
		const text = [
			mentionToken("Old Name", friend.steamId),
			"@mn_friend",
			`@${friend.steamId}`,
			mentionToken("Me", author.steamId),
		].join(" ");
		const { postId } = await createPost(author, text);
		const notes = await mentionsOf(friend);
		expect(notes).toHaveLength(1);
		expect(notes[0]?.payload).toMatchObject({ href: `/activity/${postId}` });
		expect(await mentionsOf(author)).toHaveLength(0);
	});

	test("an edit tells only the players it adds", async () => {
		const author = await viewer("ed-author");
		const first = await viewer("ed-first");
		const second = await viewer("ed-second");
		const one = mentionToken("First", first.steamId);
		const two = mentionToken("Second", second.steamId);
		const { postId } = await createPost(author, `hi ${one}`);
		await editPost(author, postId, `hi ${one} and ${two}`);
		await editPost(author, postId, `hello ${one} and ${two}`);
		expect(await mentionsOf(first)).toHaveLength(1);
		expect(await mentionsOf(second)).toHaveLength(1);
	});

	test("a mentioned subscriber gets the mention alone, linked to the comment", async () => {
		const author = await viewer("cm-author");
		const writer = await viewer("cm-writer");
		const { postId } = await createPost(author, "thoughts?");
		const { comment } = await addComment(
			writer,
			postId,
			`agree ${mentionToken("Op", author.steamId)}`
		);
		const notes = await NotificationModel.find({
			recipientId: author.userId,
		}).lean();
		expect(notes.map((n) => n.type)).toEqual(["social.mention"]);
		expect(notes[0]?.payload).toMatchObject({
			href: `/activity/${postId}#comment-${comment.id}`,
		});
	});

	test("nobody outside the audience is told", async () => {
		const author = await viewer("au-author");
		const member = await viewer("au-member");
		const outsider = await viewer("au-outsider");
		const text = [
			mentionToken("M", member.steamId),
			mentionToken("O", outsider.steamId),
		].join(" ");
		const told = await notifyMentions({
			audience: [member.userId, author.userId],
			authorId: author.id,
			authorName: author.name,
			context: "post",
			postId: new mongoose.Types.ObjectId(),
			text,
		});
		expect(told.map(String)).toEqual([String(member.userId)]);
		expect(await mentionsOf(outsider)).toHaveLength(0);
	});
});
