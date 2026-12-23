// The site shows an AFK player as away (#200): titan-server puts the AFK state
// in every player row and sends the row again when it changes. Source pins.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SERVER = join(
	import.meta.dir,
	"../../game/tf/addons/sourcemod/scripting/titan-server"
);
const read = (name: string) =>
	readFileSync(join(SERVER, name), "utf8").replaceAll("\r\n", "\n");
const TELLS_THE_SITE =
	/void TitanAfk_OnChanged\(int client, bool afk\)\n\{\n\tStatus_OnAfkChanged\(client\);/u;
const ONLY_WHEN_READ =
	/\tif \(s_bApiReadsAfk\)\n\t\{\n\t\trow\.SetBool\("afk"/u;

describe("AFK players on the site (#200)", () => {
	test("every row of the live player list says whether the player is AFK", () => {
		expect(read("status.sp")).toContain(
			'row.SetBool("afk", TitanAfk_Is(client));'
		);
		expect(read("heartbeat.sp")).toContain("Status_SetPlayer(row, client);");
	});

	test("nothing is sent to an API that does not say it reads it", () => {
		const status = read("status.sp");
		expect(status).toContain('TitanAPI_GetServerInt("server.readsAfk", reads)');
		expect(status).toMatch(ONLY_WHEN_READ);
		expect(status).toContain("if (s_bApiReadsAfk && s_bListed[client]");
	});

	test("going AFK and coming back are both reported, vote or no vote", () => {
		expect(read("afkvotes.sp")).toMatch(TELLS_THE_SITE);
	});
});
