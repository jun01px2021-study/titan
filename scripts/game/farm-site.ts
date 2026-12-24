// The website's side of game/tests/farm-perks.sh (titantf/titan#1754): the real
// API of this checkout on a test database of its own, and in front of it a
// relay that the TF2 server talks to. The relay can lose one answer to a
// purchase, as a bad connection does, so the server sends that purchase again.
//
//   bun scripts/game/farm-site.ts <port>      the API itself listens on port + 1
//   GET  /test/token                          the token of the test server
//   POST /test/farm?steamId=[&gems=][&seconds=]
//                                             sets gems and time left, says what there is
//   POST /test/lose                           the next answer to a purchase is lost
//
// It writes one line for each purchase that arrives: its place, its id and what
// the API said.
import { serve } from "bun";
import { dbScript, type Registration, startApi } from "./live/api";
import type { LiveConfig } from "./live/config";

const PURCHASE = "farm.perks.buy";
const port = Number(process.argv[2]);
const cfg: LiveConfig = {
	apiPort: port + 1,
	cacheDir: "",
	dbUrl:
		"mongodb://127.0.0.1:27017/hype_test_farm_perks?replicaSet=rs0&directConnection=true",
	keep: false,
	map: "",
	port: 27_015,
	rconPassword: "",
	serverDir: "",
	suites: [],
};

interface Batch {
	events?: { id: string; type: string }[];
}
interface Answer {
	results?: { code?: string; id: string; status: string }[];
}

let lose = false;
/** How often each purchase arrived. */
const seen = new Map<string, number>();
/** Ids are long and random: the log says which purchase it is, by its place. */
const places = new Map<string, number>();

function logPurchases(batch: Batch, answer: Answer): boolean {
	let found = false;
	for (const { id, type } of batch.events ?? []) {
		if (type !== PURCHASE) {
			continue;
		}
		found = true;
		const times = (seen.get(id) ?? 0) + 1;
		seen.set(id, times);
		places.set(id, places.get(id) ?? places.size + 1);
		const said = answer.results?.find((row) => row.id === id);
		console.log(
			`purchase ${places.get(id)}, sent ${times}x: ${said?.status ?? "no answer"} ${said?.code ?? ""}`.trim()
		);
	}
	return found;
}

function test(url: URL): Response {
	if (url.pathname === "/test/token") {
		return new Response(registration.token);
	}
	if (url.pathname === "/test/lose") {
		lose = true;
		return Response.json({ ok: true });
	}
	const { searchParams: ask } = url;
	return Response.json(
		dbScript<unknown>(cfg, [
			"farm",
			ask.get("steamId") ?? "",
			ask.get("gems") ?? "-",
			ask.get("seconds") ?? "",
		])
	);
}

async function relay(request: Request, url: URL): Promise<Response> {
	const body = await request.text();
	const headers = new Headers(request.headers);
	headers.delete("content-length");
	headers.delete("host");
	const answer = await fetch(
		`http://127.0.0.1:${cfg.apiPort}${url.pathname}${url.search}`,
		{ body: body === "" ? undefined : body, headers, method: request.method }
	);
	const text = await answer.text();
	const back = new Headers(answer.headers);
	for (const name of [
		"content-encoding",
		"content-length",
		"transfer-encoding",
	]) {
		back.delete(name);
	}
	if (
		body.includes(`"${PURCHASE}"`) &&
		logPurchases(JSON.parse(body) as Batch, JSON.parse(text) as Answer) &&
		lose
	) {
		lose = false;
		console.log("that answer is lost");
		return new Response("", { status: 502 });
	}
	return new Response(answer.status === 304 ? null : text, {
		headers: back,
		status: answer.status,
	});
}

const registration = dbScript<Registration>(cfg, ["idle", String(cfg.port)]);
const api = await startApi(cfg);
process.on("exit", () => api.kill());
const site = serve({
	fetch: (request) => {
		const url = new URL(request.url);
		return url.pathname.startsWith("/test/") ? test(url) : relay(request, url);
	},
	hostname: "127.0.0.1",
	idleTimeout: 120,
	port,
});
console.log(`listening on ${site.port}`);
