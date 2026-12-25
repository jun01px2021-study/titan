// What a bucket does with a video of the photo wall (#1141), for the picture
// store of these walks (./picture-store.ts): an upload in parts, a copy from
// one bucket to the other, and reading a range of a file.
import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";

/** Everything the store holds, by "<bucket>/<key>". */
export type Objects = Map<string, Buffer>;

export interface Asked {
	body: Buffer;
	copyFrom: string | undefined;
	method: string;
	/** "<bucket>/<key>". */
	path: string;
	query: URLSearchParams;
}

const RANGE = /^bytes=(\d+)-(\d*)$/;
const PART = /<PartNumber>(\d+)<\/PartNumber>/g;

export const etagOf = (bytes: Buffer): string =>
	`"${createHash("md5").update(bytes).digest("hex")}"`;

function xml(res: ServerResponse, status: number, body: string): void {
	res.writeHead(status, {
		"content-length": Buffer.byteLength(body),
		"content-type": "application/xml",
	});
	res.end(body);
}

/** Uploads in parts that are open: their parts, by number. */
export class OpenUploads {
	private count = 0;
	private readonly uploads = new Map<string, Map<number, Buffer>>();

	/** Answers what belongs to an upload in parts; false: something else. */
	answer(objects: Objects, asked: Asked, res: ServerResponse): boolean {
		if (asked.method === "POST" && asked.query.has("uploads")) {
			this.count += 1;
			const id = `upload-${this.count}`;
			this.uploads.set(id, new Map());
			xml(
				res,
				200,
				`<InitiateMultipartUploadResult><UploadId>${id}</UploadId></InitiateMultipartUploadResult>`
			);
			return true;
		}
		const id = asked.query.get("uploadId");
		if (id === null) {
			return false;
		}
		const parts = this.uploads.get(id);
		if (!parts) {
			xml(res, 404, "<Error><Code>NoSuchUpload</Code></Error>");
			return true;
		}
		if (asked.method === "PUT") {
			parts.set(Number(asked.query.get("partNumber")), asked.body);
			res
				.writeHead(200, { "content-length": 0, etag: etagOf(asked.body) })
				.end();
			return true;
		}
		if (asked.method === "POST") {
			const whole = [...asked.body.toString().matchAll(PART)].map(
				([, number]) => parts.get(Number(number)) ?? Buffer.alloc(0)
			);
			objects.set(asked.path, Buffer.concat(whole));
		}
		// Joined, or thrown away (DELETE).
		this.uploads.delete(id);
		xml(res, 200, "<CompleteMultipartUploadResult/>");
		return true;
	}
}

/** PUT with a source: the store copies the object itself. */
export function copyObject(
	objects: Objects,
	{ copyFrom, path }: Asked,
	res: ServerResponse
): void {
	const source = objects.get(decodeURIComponent(copyFrom ?? "").slice(1));
	if (!source) {
		xml(res, 404, "<Error><Code>NoSuchKey</Code></Error>");
		return;
	}
	objects.set(path, source);
	xml(res, 200, "<CopyObjectResult/>");
}

/** The bytes a Range header asks for, and what the answer says of them. */
export function rangeOf(
	body: Buffer,
	range: string | undefined
): { bytes: Buffer; contentRange: string } | null {
	const [, from, to] = RANGE.exec(range ?? "") ?? [];
	if (from === undefined || Number(from) >= body.length) {
		return null;
	}
	const start = Number(from);
	const end = Math.min(to ? Number(to) : body.length - 1, body.length - 1);
	return {
		bytes: body.subarray(start, end + 1),
		contentRange: `bytes ${start}-${end}/${body.length}`,
	};
}
