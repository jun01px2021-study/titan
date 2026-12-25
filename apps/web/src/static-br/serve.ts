// The site's scripts and styles, sent as the Brotli copies the image build
// wrote beside them (write.ts, #1459). Next only knows gzip, and Cloudflare
// packs that again in a hurry; a copy packed once with time to spare is about
// a sixth smaller, and Cloudflare passes it on as it is.
//
// Loaded before the server (apps/web/Dockerfile: `node --import`): a request
// for a file that has a copy is handed to Next as a request for the copy, so
// caching, ranges and the security headers stay Next's own. Without copies
// (dev, a plain `next start`) nothing changes.

import { existsSync, readdirSync } from "node:fs";
import http, {
	type IncomingMessage,
	type RequestListener,
	type ServerResponse,
} from "node:http";
import { join } from "node:path";

const PREFIX = "/_next/static/";
const COPY = ".br";
const TYPES: Record<string, string> = {
	css: "text/css; charset=UTF-8",
	js: "application/javascript; charset=UTF-8",
};

/** The addresses that have a Brotli copy, from the files of `.next/static`. */
export const withCopies = (files: readonly string[]): Set<string> =>
	new Set(
		files
			.filter((file) => file.endsWith(COPY))
			.map((file) => PREFIX + file.slice(0, -COPY.length).replaceAll("\\", "/"))
	);

/** Whether an Accept-Encoding header takes Brotli (`br;q=0` refuses it). */
export const takesBrotli = (accept: string | undefined): boolean =>
	(accept ?? "").split(",").some((part) => {
		const [name, ...params] = part.split(";").map((word) => word.trim());
		return (
			name === "br" &&
			!params.some(
				(word) => word.startsWith("q=") && Number(word.slice(2)) === 0
			)
		);
	});

/** Points a request at the Brotli copy of its file, when there is one. */
export function sendCopy(
	copies: ReadonlySet<string>,
	req: Pick<IncomingMessage, "headers" | "url">,
	res: Pick<ServerResponse, "setHeader">
): void {
	const url = req.url ?? "";
	const cut = url.indexOf("?");
	const path = cut === -1 ? url : url.slice(0, cut);
	const type = TYPES[path.slice(path.lastIndexOf(".") + 1)];
	if (!(type && copies.has(path))) {
		return;
	}
	res.setHeader("Vary", "Accept-Encoding");
	if (!takesBrotli(req.headers["accept-encoding"])) {
		return;
	}
	req.url = path + COPY + url.slice(path.length);
	res.setHeader("Content-Encoding", "br");
	res.setHeader("Content-Type", type);
}

const folder = join(process.cwd(), ".next/static");
const written = withCopies(
	existsSync(folder)
		? (readdirSync(folder, { recursive: true }) as string[])
		: []
);

if (written.size > 0) {
	const { createServer } = http;
	Object.assign(http, {
		createServer(...args: unknown[]) {
			const listener = args.at(-1);
			if (typeof listener === "function") {
				args[args.length - 1] = ((req, res) => {
					sendCopy(written, req, res);
					listener(req, res);
				}) satisfies RequestListener;
			}
			return Reflect.apply(createServer, http, args);
		},
	});
	console.log(`${written.size} scripts and styles have a Brotli copy`);
}
