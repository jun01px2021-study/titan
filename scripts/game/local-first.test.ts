// biome-ignore-all lint/performance/useTopLevelRegex: each pattern is used once, next to the finding it pins
// In-game commands answer locally first (HK <-> API is ~0.4-1 s a round trip),
// and TitanAPI_Get never recurses (live HK / soak "Not enough space on the
// heap" in Http_SortStrings <- Http_CacheKey <- Http_Get <- Native_Get).
// Source pins on extracted function bodies, plus a model of the cache key
// bound, next to `scripts/game/compile.sh` (warnings as errors).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game/tf/addons/sourcemod/scripting"
);
const read = (rel: string) => readFileSync(join(SCRIPTING, rel), "utf8");

/** Body (between the outer braces) of a SourcePawn function definition. */
function body(name: string, source: string): string {
	const head = new RegExp(
		`^(?:public |static |stock )*[A-Za-z_][\\w:]* ${name}\\([^;{]*?\\)\\s*\\{`,
		"mu"
	);
	const m = head.exec(source);
	if (!m) {
		throw new Error(`function ${name} not found`);
	}
	let depth = 1;
	let i = m.index + m[0].length;
	const start = i;
	for (; i < source.length && depth > 0; i += 1) {
		if (source[i] === "{") {
			depth += 1;
		} else if (source[i] === "}") {
			depth -= 1;
		}
	}
	return source.slice(start, i - 1);
}

/** Top-level comma split of a call's argument text. */
function args(text: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let quoted = false;
	let cur = "";
	for (const c of text) {
		if (c === '"') {
			quoted = !quoted;
		} else if (!quoted && c === "(") {
			depth += 1;
		} else if (!quoted && c === ")") {
			depth -= 1;
		} else if (!quoted && depth === 0 && c === ",") {
			out.push(cur.trim());
			cur = "";
			continue;
		}
		cur += c;
	}
	out.push(cur.trim());
	return out;
}

interface Call {
	args: string[];
	at: number;
	file: string;
	src: string;
}

/** Every call of `name` in the plugin sources: file, args, offset. */
function getCalls(name = "TitanAPI_Get"): Call[] {
	const calls: Call[] = [];
	const files = readdirSync(SCRIPTING, { recursive: true, encoding: "utf8" })
		.filter((f) => f.endsWith(".sp") && !f.startsWith("include"))
		.map((f) => f.replaceAll("\\", "/"));
	for (const file of files) {
		const src = read(file);
		for (const m of src.matchAll(new RegExp(`\\b${name}\\(`, "gu"))) {
			let depth = 1;
			let i = m.index + m[0].length;
			const start = i;
			for (; i < src.length && depth > 0; i += 1) {
				if (src[i] === "(") {
					depth += 1;
				} else if (src[i] === ")") {
					depth -= 1;
				}
			}
			calls.push({
				file,
				args: args(src.slice(start, i - 1)),
				at: m.index,
				src,
			});
		}
	}
	return calls;
}

/** The paths a call asks for, as they stand in the source; "" for one not found. */
function pathsOf(call: Call): string[] {
	const path = call.args[0] ?? "";
	if (path.startsWith('"')) {
		return [path];
	}
	// A built path: the last Format into it before the call.
	const before = call.src.slice(0, call.at);
	const formats = [
		...before.matchAll(
			new RegExp(
				`Format(?:Ex)?\\(${path}, sizeof\\(${path}\\), ("[^"]*")`,
				"gu"
			)
		),
	];
	// Or a constant of the same file.
	const found =
		formats.at(-1)?.[1] ??
		call.src.match(new RegExp(`^#define ${path}\\s+("[^"]*")`, "mu"))?.[1];
	if (found) {
		return [found];
	}
	// Or a parameter of the function around it: the paths of that one's callers.
	const around = [
		...before.matchAll(/^(?:static |stock )*void (\w+)\(([^;{]*?)\)\s*\{/gmu),
	].at(-1);
	const callers = around?.[2]?.startsWith(`const char[] ${path},`)
		? getCalls(around[1]).filter((c) => !c.args[0]?.startsWith("const char"))
		: [];
	return callers.length > 0 ? callers.flatMap(pathsOf) : [""];
}

const http = read("titan-api/http.sp");

/**
 * Model of Http_CacheKey: the key, or null when it would not fit (`maxlen`
 * from `char cacheKey[N]`, the 64/256 name/value buffers of the plugin).
 */
function cacheKey(
	path: string,
	query: Record<string, string>,
	maxlen: number
): string | null {
	let key = `get:${path}`;
	if (key.length >= maxlen - 1) {
		return null;
	}
	const names = Object.keys(query).sort();
	for (const [i, name] of names.entries()) {
		const value = query[name] ?? "";
		if (name.length >= 63 || value.length >= 255) {
			return null;
		}
		const next = `${key}${i === 0 ? "?" : "&"}${name}=${value}`;
		if (next.length >= maxlen - 1) {
			return null;
		}
		key = next;
	}
	return key;
}

describe("TitanAPI_Get: no recursion, bounded cache key (heap)", () => {
	const get = body("Http_Get", http);
	const key = body("Http_CacheKey", http);

	test("a local answer is delivered on the next frame, never inside the call", () => {
		expect(get).not.toContain("Http_Call(");
		expect(get.match(/Http_Defer\(/gu)?.length).toBe(2);
		expect(body("Http_Defer", http)).toContain(
			"RequestFrame(Frame_HttpDeliver, pack)"
		);
		const deliver = body("Frame_HttpDeliver", http);
		expect(deliver).toContain("Http_Call(fwd, status, body, error, data)");
		expect(deliver).toContain("delete body;");
		expect(deliver).toContain("delete fwd;");
	});

	test("no plugin sort comparator (the frame the heap ran out in)", () => {
		expect(http).not.toMatch(/SortCustom\(/u);
		expect(http).not.toMatch(/Http_SortStrings\(/u);
		expect(key).toContain("names.Sort(Sort_Ascending, Sort_String)");
	});

	test("a key that would be cut is never cached", () => {
		expect(key).toContain(
			"snap.GetKey(i, name, sizeof(name)) >= sizeof(name) - 1"
		);
		expect(key).toContain(
			"query.GetString(name, value, sizeof(value), valueLen)"
		);
		expect(key).toContain("valueLen >= sizeof(value) - 1 || len >= maxlen - 1");
		expect(key).toContain("char name[64], value[256];");
		expect(get).toMatch(
			/if \(waitSeconds > 0 \|\| !Http_CacheKey\(path, query, cacheKey, sizeof\(cacheKey\)\)\)\s*\{\s*cacheKey\[0\] = '\\0';\s*cacheSeconds = 0;\s*freshSeconds = 0;/u
		);
		// The response side reads back the same key size.
		const sizes = [...http.matchAll(/char cacheKey\[(?<size>\d+)\]/gu)].map(
			(m) => Number(m.groups?.size)
		);
		expect(sizes).toEqual([512, 512]);
	});

	test("many or large query params: not cached, distinct small queries keep distinct keys", () => {
		const max = 512;
		const many: Record<string, string> = {};
		for (let i = 0; i < 200; i += 1) {
			many[`param${i}`] = `value${i}`;
		}
		expect(cacheKey("/server/commands", many, max)).toBeNull();
		expect(cacheKey("/news", { q: "x".repeat(300) }, max)).toBeNull();
		expect(cacheKey("/news", { ["n".repeat(80)]: "1" }, max)).toBeNull();
		expect(cacheKey(`/${"p".repeat(600)}`, {}, max)).toBeNull();
		// A query that just fits stays whole; one more byte and it is not cached.
		const fit = cacheKey("/a", { q: "y".repeat(254) }, max);
		expect(fit).toBe(`get:/a?q=${"y".repeat(254)}`);
		const near: Record<string, string> = {};
		for (let i = 0; i < 40; i += 1) {
			near[`k${String(i).padStart(2, "0")}`] = "v".repeat(6);
		}
		const whole = cacheKey("/b", near, max);
		expect(whole?.length).toBeLessThan(max - 1);
		const more = { ...near, k99: "v".repeat(200) };
		expect(cacheKey("/b", more, max)).toBeNull();
		// Order-independent and never truncated into a shared prefix.
		expect(cacheKey("/c", { b: "2", a: "1" }, max)).toBe("get:/c?a=1&b=2");
		expect(cacheKey("/c", { a: "1" }, max)).not.toBe(
			cacheKey("/c", { a: "1", b: "2" }, max)
		);
	});

	test("freshSeconds: optional 7th native param, local first only when online", () => {
		const natives = read("titan-api/natives.sp");
		expect(body("Native_Get", natives)).toContain(
			"numParams >= 7 ? GetNativeCell(7) : 0"
		);
		expect(read("include/titan/api.inc")).toMatch(
			/native void TitanAPI_Get\([^;]*int freshSeconds = 0\);/u
		);
		expect(get.indexOf("Http_Cached(cacheKey, freshSeconds)")).toBeGreaterThan(
			get.indexOf("if (offline || path[0] != '/')")
		);
		expect(get).toContain("if (freshSeconds > cacheSeconds)");
	});

	test("freshSeconds only on server-wide reads (never a player's own data)", () => {
		const fresh = getCalls().filter((c) => c.args.length >= 7);
		expect(fresh.length).toBeGreaterThanOrEqual(15);
		for (const call of fresh) {
			for (const path of pathsOf(call)) {
				expect(`${call.file}: ${path}`).toMatch(/: "\/(?!players|me\b)/u);
			}
			expect(Number.isNaN(Number(call.args[5]))).toBe(false);
			expect(call.args[5]).toBe("0"); // never on a long poll
		}
		// The mission board has the player's own best: always from the website.
		const board = getCalls("Records_Fetch").filter(
			(c) => c.args[0] === '"/mvm/records/board"'
		);
		expect(board.map((c) => c.args[4])).toEqual(["0"]);
	});
});

describe("outbox: an immediate row does not wait for the 1 s tick", () => {
	test("an urgent row queued while a batch flew goes out on the next frame", () => {
		const handle = body("Sync_HandleBatch", read("titan-api/sync.sp"));
		const tail = handle.slice(handle.lastIndexOf("Sync_ApplyTuning(config)"));
		expect(tail).toMatch(
			/if \(g_bUrgent\)\s*\{\s*RequestFrame\(Frame_Flush\);/u
		);
	});
});

describe("!inv: backpack pages from memory", () => {
	const cache = read("titan-items/invcache.sp");

	test("opening the backpack reads the cache before the API", () => {
		const open = body("Backpack_Open", read("titan-items/backpack.sp"));
		expect(open.indexOf("InvCache_Get(")).toBeGreaterThan(-1);
		expect(open.indexOf("InvCache_Get(")).toBeLessThan(
			open.indexOf("InvCache_Fetch(")
		);
		expect(open).not.toContain("TitanAPI_Get(");
	});

	test("an applied event that moves items or a section change marks the pages stale, a leave drops them", () => {
		const results = read("titan-items/actions_results.sp");
		expect(body("TitanAPI_OnEventResult", results)).toContain(
			"InvCache_OnEventResult(type, steamId64, status)"
		);
		const result = body("InvCache_OnEventResult", cache);
		expect(result).toMatch(
			/if \(\(status != TitanEvent_Applied && status != TitanEvent_Duplicate\) \|\| steamId64\[0\] == '\\0'\s*\|\| !InvCache_MovesItems\(type\)\)\s*\{\s*return;/u
		);
		expect(result).toContain("InvCache_Invalidate(client)");
		expect(result).not.toContain("InvCache_Drop(");
		const invalidate = body("InvCache_Invalidate", cache);
		expect(invalidate).toContain("InvCache_Bump(client)");
		expect(invalidate).not.toContain("InvCache_Drop(");
		expect(body("InvCache_Bump", cache)).toContain("s_Epoch[client]++");
		const items = read("titan-items.sp");
		expect(body("TitanAPI_OnPlayerSectionUpdated", items)).toMatch(
			/StrEqual\(section, "inventory"\)[^{]*\{\s*InvCache_Invalidate\(client\);/u
		);
		expect(body("TitanAPI_OnPlayerUnloading", items)).toMatch(
			/if \(!mapChange\)\s*\{\s*InvCache_Drop\(client\);/u
		);
		expect(body("OnClientDisconnect", items)).toContain(
			"InvCache_OnDisconnect(client)"
		);
		const disconnect = body("InvCache_OnDisconnect", cache);
		expect(disconnect).toContain("delete s_Refetch[client]");
		expect(disconnect).not.toContain("InvCache_Drop(");
		expect(body("TitanAPI_OnPlayerLoaded", items)).toContain(
			"InvCache_OnPlayerLoaded(client, fromCache)"
		);
		const loaded = body("InvCache_OnPlayerLoaded", cache);
		expect(loaded).toContain("InvCache_Claim(client)");
		expect(loaded).toContain("InvCache_Bump(client)");
		expect(body("InvCache_Claim", cache)).toMatch(
			/if \(s_Owner\[client\] != userId\)\s*\{\s*InvCache_Drop\(client\);/u
		);
		expect(body("InvCache_Drop", cache)).toContain("s_Epoch[client]++");
	});

	test("a page read before an item moved never overwrites a stored page (epoch)", () => {
		expect(body("InvCache_Fetch", cache)).toContain(
			"pack.WriteCell(s_Epoch[client])"
		);
		const onPage = body("InvCache_OnPage", cache);
		expect(onPage).toContain("int epoch = pack.ReadCell();");
		expect(onPage).toContain(
			"stored = InvCache_Store(client, key, epoch, body)"
		);
		const store = body("InvCache_Store", cache);
		expect(store).toMatch(
			/if \(had && epoch != s_Epoch\[client\]\)\s*\{\s*return false;/u
		);
		expect(store).toContain("s_Pages[client].SetValue(key, CloneHandle(body))");
		expect(store).toContain("meta[0] = epoch;");
		expect(store.indexOf("epoch != s_Epoch[client]")).toBeLessThan(
			store.indexOf("CloneHandle(body)")
		);
		expect(body("InvCache_Stored", cache)).toContain(
			"fresh = meta[0] == s_Epoch[client] && GetTime() - meta[1] < INVCACHE_SECONDS;"
		);
		expect(body("InvCache_Get", cache)).toMatch(
			/if \(open && !fresh\)\s*\{\s*InvCache_Revalidate\(client, view, filter, page\);/u
		);
	});
});
