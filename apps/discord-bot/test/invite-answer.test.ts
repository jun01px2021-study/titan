// The Accept and Decline buttons of a guild invite sent as a DM: who answers,
// what the message says afterwards, and what stays private.
import { describe, expect, test } from "bun:test";

import type { Backend } from "../src/backend";
import type { InviteDmAnswer } from "../src/backend-world";
import { createCommands } from "../src/commands";
import { interactionSchema, ResponseType } from "../src/interaction";
import { inviteButtons, readInviteButton } from "../src/invite-buttons";
import { command, fakeBackend, ID } from "./fixtures";
import { SITE } from "./game-bot";

const INVITE = "65f0000000000000000000b1";
const FIRST_LINE =
	"Bravo invited you to join the guild \\[FIX\\] Fixture Guild.";
const [ACCEPT, DECLINE] = inviteButtons(INVITE).components.map(
	(b) => b.custom_id
);

function setup(over: Partial<Backend> = {}) {
	const fake = fakeBackend();
	const errors: string[] = [];
	const handle = createCommands({
		backend: { ...fake.backend, ...over },
		color: 0,
		siteName: "Hype",
		siteUrl: SITE,
	});
	const press = (customId: string | undefined, discordId = ID.alpha) =>
		handle(
			interactionSchema.parse(
				command("", discordId, undefined, {
					data: { component_type: 2, custom_id: customId },
					guild_id: undefined,
					member: undefined,
					message: { content: `${FIRST_LINE}\nGuild page: <${SITE}>`, id: "1" },
					type: 3,
					user: { id: discordId },
				})
			),
			(_err, name) => errors.push(name)
		);
	return { calls: fake.calls, errors, press };
}

describe("the buttons", () => {
	test("carry the invite and the answer, and nothing else is one", () => {
		expect(readInviteButton(ACCEPT)).toEqual({ accept: true, id: INVITE });
		expect(readInviteButton(DECLINE)).toEqual({ accept: false, id: INVITE });
		for (const other of [
			undefined,
			"",
			"guild-invite:accept:1",
			`guild-invite:kick:${INVITE}`,
			`x${ACCEPT}`,
		]) {
			expect(readInviteButton(other)).toBeNull();
		}
	});
});

describe("a pressed button", () => {
	test("answers for the one who pressed it, and the message says so", async () => {
		const { calls, press } = setup();
		const joined = await press(ACCEPT);
		expect(joined.type).toBe(ResponseType.UpdateMessage);
		expect(joined.data).toEqual({
			allowed_mentions: { parse: [] },
			components: [],
			content: `${FIRST_LINE}\nYou joined \\[FIX\\] Fixture Guild.`,
		});
		const declined = await press(DECLINE, ID.bravo);
		expect(declined.data?.content).toContain("You declined the invite");
		expect(calls).toEqual([
			`answer:${ID.alpha}:${INVITE}:true`,
			`answer:${ID.bravo}:${INVITE}:false`,
		]);
	});

	test("an invite that is gone says so and loses its buttons", async () => {
		const { press } = setup({
			answerGuildInvite: () =>
				Promise.resolve({
					message: "That guild invite is no longer open.",
					status: "gone",
				}),
		});
		const res = await press(ACCEPT);
		expect(res.type).toBe(ResponseType.UpdateMessage);
		expect(res.data?.components).toEqual([]);
		expect(res.data?.content).toContain("no longer open");
	});

	test("an invite withdrawn at that moment becomes a request and settles it", async () => {
		const { press } = setup({
			answerGuildInvite: () =>
				Promise.resolve({
					message:
						"The invite was just withdrawn, so you asked to join [FIX] Fixture Guild.",
					status: "requested",
				}),
		});
		const res = await press(ACCEPT);
		expect(res.type).toBe(ResponseType.UpdateMessage);
		expect(res.data?.components).toEqual([]);
		expect(res.data?.content).toContain("you asked to join");
	});

	test.each<[InviteDmAnswer, string]>([
		[
			{ message: "This guild already has 25 members.", status: "refused" },
			"already has 25 members",
		],
		[
			{ message: "Banned players cannot use guilds.", status: "banned" },
			"Banned players",
		],
		[{ message: "Not linked.", status: "not_linked" }, "not linked to one"],
	])("%o is a private reply and the buttons stay", async (answer, text) => {
		const { press } = setup({
			answerGuildInvite: () => Promise.resolve(answer),
		});
		const res = await press(ACCEPT);
		expect(res.type).toBe(ResponseType.ChannelMessage);
		expect(res.data?.flags).toBe(64);
		expect(res.data?.content).toContain(text);
	});

	test("a failed call and an unknown button never throw", async () => {
		const down = setup({
			answerGuildInvite: () => Promise.reject(new Error("backend timed out")),
		});
		expect((await down.press(ACCEPT)).data?.content).toContain("Try again");
		expect(down.errors).toEqual(["guild invite button"]);
		const { calls, press } = setup();
		expect((await press("something-else")).data?.content).toContain(
			"not supported"
		);
		expect(calls).toEqual([]);
	});
});
