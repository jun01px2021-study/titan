import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { useProfileMedals } from "./use-profile-medals";

const STEAM_ID = "76561198000000001";

function Probe() {
	const { failed, sources } = useProfileMedals(STEAM_ID);
	return <i>{sources || failed ? "drawn" : "blank"}</i>;
}

describe("useProfileMedals", () => {
	test("draws nothing before hydration, also when another card has the answer (#1931)", () => {
		const client = new QueryClient();
		client.setQueryData(["medals", "players", STEAM_ID], {});
		client.setQueryData(["social", "profiles", STEAM_ID, "levels"], null);
		client.setQueryData(["progression", "seasons", "players", STEAM_ID], null);
		client.setQueryData(["seasons", "overview"], { items: [] });
		const html = renderToStaticMarkup(
			<QueryClientProvider client={client}>
				<Probe />
			</QueryClientProvider>
		);
		expect(html).toBe("<i>blank</i>");
	});
});
