// The call to OpenCode Go (#1999), against a stand-in for its address.
//   cd apps/server && bun test src/services/updates/releases/opencode.test.ts
import { afterEach, describe, expect, spyOn, test } from "bun:test";

import { openCode } from "./opencode";

const ASK = { session: "titan-updates:2026-12-24", system: "rules", user: "1" };
const reply = (content: string, finish_reason = "stop") =>
	Response.json({ choices: [{ finish_reason, message: { content } }] });

const fetchSpy = spyOn(globalThis, "fetch");
const answerWith = (response: Response) =>
	fetchSpy.mockImplementation((() =>
		Promise.resolve(response)) as unknown as typeof fetch);

afterEach(() => {
	fetchSpy.mockReset();
});

describe("OpenCode Go", () => {
	test("gets the key in the header only, and gives its text", async () => {
		answerWith(reply(" the text "));
		expect(await openCode("not-a-real-key")(ASK)).toBe("the text");
		const [call] = fetchSpy.mock.calls;
		const init = call?.[1];
		expect(String(call?.[0])).toStartWith("https://opencode.ai/");
		expect(new Headers(init?.headers).get("authorization")).toBe(
			"Bearer not-a-real-key"
		);
		expect(String(init?.body)).not.toContain("not-a-real-key");
	});

	test.each<[string, () => Response, string]>([
		["an error", () => new Response("busy", { status: 503 }), "503"],
		["a cut answer", () => reply("half a te", "length"), "length"],
		["an empty one", () => reply(""), "no whole answer"],
		["something else", () => Response.json({ no: 1 }), "no whole answer"],
	])("%s is no answer", async (_, response, reason) => {
		answerWith(response());
		await expect(openCode("not-a-real-key")(ASK)).rejects.toThrow(reason);
	});
});
