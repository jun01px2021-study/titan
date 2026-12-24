// A picture bucket for the walk of the map screenshots (#426). The test site
// has none, so there its API is pointed here (the MEDIA_S3_* settings of
// .github/workflows/e2e-one.yml): it writes and reads through its own S3
// client, and the browser gets from media.titan.tf what the API stored.
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { crc32, deflateSync } from "node:zlib";

import type { Page } from "@playwright/test";

/** Where MEDIA_S3_ENDPOINT points. */
const PORT = 3198;
/** MEDIA_S3_BUCKET: the public one. */
const PUBLIC_BUCKET = "e2e-media";
/** MEDIA_PUBLIC_URL, and where the web reads every picture from. */
export const MEDIA = "https://media.titan.tf";
const MISSING =
	'<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>No such key.</Message></Error>';

export interface PictureStore {
	close: () => Promise<void>;
	/** A public object, by its key. */
	open: (key: string) => Buffer | undefined;
}

async function answer(
	objects: Map<string, Buffer>,
	req: IncomingMessage,
	res: ServerResponse
): Promise<void> {
	// "/<bucket>/<key>", the address of an object in any S3 store.
	const path = new URL(req.url ?? "/", MEDIA).pathname.slice(1);
	if (req.method === "PUT") {
		const parts: Buffer[] = [];
		for await (const part of req) {
			parts.push(part as Buffer);
		}
		const bytes = Buffer.concat(parts);
		objects.set(path, bytes);
		const etag = createHash("md5").update(bytes).digest("hex");
		res.writeHead(200, { "content-length": 0, etag: `"${etag}"` }).end();
		return;
	}
	if (req.method === "DELETE") {
		objects.delete(path);
		res.writeHead(204).end();
		return;
	}
	const found = objects.get(path);
	const body = found ?? Buffer.from(MISSING);
	res.writeHead(found ? 200 : 404, {
		"content-length": body.length,
		"content-type": found ? "image/webp" : "application/xml",
	});
	res.end(req.method === "HEAD" ? undefined : body);
}

export async function startPictureStore(): Promise<PictureStore> {
	const objects = new Map<string, Buffer>();
	const server = createServer((req, res) => {
		answer(objects, req, res).catch(() => res.destroy());
	});
	server.listen(PORT, "127.0.0.1");
	await once(server, "listening");
	return {
		close: async () => {
			const closed = once(server, "close");
			server.close();
			server.closeAllConnections();
			await closed;
		},
		open: (key) => objects.get(`${PUBLIC_BUCKET}/${key}`),
	};
}

/** The page gets the players' pictures from the store, or not at all. */
export async function showStored(
	page: Page,
	store: PictureStore
): Promise<void> {
	await page.route(`${MEDIA}/gallery/**`, (route) => {
		const key = new URL(route.request().url()).pathname.slice(1);
		const body = store.open(key);
		return body
			? route.fulfill({ body, contentType: "image/webp" })
			: route.fulfill({ status: 404 });
	});
}

const WIDTH = 1280;
const HEIGHT = 720;
const TILE = 80;
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(name: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(name, "latin1"), data]);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE(crc32(body), body.length + 4);
	return out;
}

/**
 * A 1280 × 720 PNG of coloured squares, others for every `words`: the server
 * refuses a picture it has seen before.
 */
export function drawPicture(words: string): Buffer {
	const columns = WIDTH / TILE;
	const colours = Array.from({ length: (columns * HEIGHT) / TILE }, (_, i) =>
		createHash("sha256").update(`${words} ${i}`).digest().subarray(0, 3)
	);
	const rows: Buffer[] = [];
	for (let y = 0; y < HEIGHT; y += 1) {
		const first = Math.floor(y / TILE) * columns;
		const squares = colours
			.slice(first, first + columns)
			.map((colour) => Buffer.alloc(TILE * 3, colour));
		// Every line starts with its filter: none.
		rows.push(Buffer.alloc(1), ...squares);
	}
	const head = Buffer.alloc(13);
	head.writeUInt32BE(WIDTH, 0);
	head.writeUInt32BE(HEIGHT, 4);
	// 8 bits a colour, red green blue.
	head.set([8, 2], 8);
	return Buffer.concat([
		PNG,
		chunk("IHDR", head),
		chunk("IDAT", deflateSync(Buffer.concat(rows))),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
