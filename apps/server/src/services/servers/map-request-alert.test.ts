// The staff alert of a new map request (#1339). Nothing reaches Discord.
import { expect, test } from "bun:test";

import { mapRequestAlert } from "./map-request-alert";

test("a map request's alert names the map and links to the staff list", () => {
	const request = {
		mapName: "pl_upward",
		reason: "Please add it",
		type: "Map Addition" as const,
	};
	const alert = mapRequestAlert(request);
	expect(alert).toMatchObject({
		path: "/admin/servers/maps",
		title: "New map request: pl_upward (Map Addition)",
	});
	// What the player wrote stays on the site.
	expect(JSON.stringify(alert)).not.toContain("Please add it");
});
