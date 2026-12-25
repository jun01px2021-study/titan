// What a request of the site throws when the network is gone (#1533): the
// notice of a change that was put back says so in plain words.
import { afterEach, expect, test } from "bun:test";
import { LOST_CONNECTION } from "@hype/contracts/lost-connection";

import { api, errorMessage } from "@/lib/api-client";

const realFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = realFetch;
});

const thrownBy = (request: Promise<unknown>) =>
	request.then(
		() => null,
		(error: unknown) => error
	);

test("reads and writes without a network say so", async () => {
	globalThis.fetch = (() =>
		Promise.reject(
			new TypeError("Failed to fetch")
		)) as unknown as typeof fetch;
	const read = await thrownBy(api.get("/api/inventory/loadout"));
	const write = await thrownBy(api.put("/api/inventory/loadout/0/2", {}));
	expect(errorMessage(read)).toBe(LOST_CONNECTION);
	expect(errorMessage(write)).toBe(LOST_CONNECTION);
});

test("an answer of the API keeps its own words", async () => {
	globalThis.fetch = (() =>
		Promise.resolve(
			Response.json(
				{ error: { code: "CONFLICT", message: "That slot is taken" } },
				{ status: 409 }
			)
		)) as unknown as typeof fetch;
	const error = await thrownBy(api.put("/api/inventory/loadout/0/2", {}));
	expect(errorMessage(error)).toBe("That slot is taken");
});
