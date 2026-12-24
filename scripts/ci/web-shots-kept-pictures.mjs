// Pictures a page uploads while test data is on (web-shots.mjs): a set with
// `keepsPictures` gets them kept inside the CI browser and shown again at their
// address, so a page that draws its own picture (a Titan 3D avatar, #1969) can
// be shot with it. Nothing is sent to titan.tf.

const UPLOADS = "https://titan.tf/api/media/uploads";
const KEPT = /^https:\/\/titan\.tf\/uploads\/([0-9a-f]{32})\.webp$/;

/** The last two digits of an id are free: a page of many players, each with a
 * file of their own, shows copies of one picture. */
const COPY_DIGITS = 2;
const numberOf = (id) => Number.parseInt(id.slice(0, -COPY_DIGITS), 16);
const idOf = (number) =>
	number
		.toString(16)
		.padStart(32 - COPY_DIGITS, "0")
		.padEnd(32, "0");

/** The id of copy `index` (0 to 255) of a kept picture. */
export const copyOf = (id, index) =>
	id.slice(0, -COPY_DIGITS) + index.toString(16).padStart(COPY_DIGITS, "0");

/** In the page, before its own code: a picture's bytes, which the browser
 * does not show a script that watches its requests. */
function tellPictures(address) {
	const send = window.fetch;
	window.fetch = async (input, init) => {
		const to = new URL(input instanceof Request ? input.url : input, location);
		const file = init?.body instanceof FormData ? init.body.get("file") : null;
		if (to.href === address && file instanceof Blob) {
			const bytes = new Uint8Array(await file.arrayBuffer());
			let text = "";
			for (const byte of bytes) {
				text += String.fromCharCode(byte);
			}
			await window.keepTestPicture(btoa(text));
		}
		return send(input, init);
	};
}

/** Keeps the pictures of one browser context; its routes go first. */
export async function keepPictures(context, name) {
	const kept = [];
	await context.exposeBinding("keepTestPicture", (_source, text) => {
		kept.push(Buffer.from(text, "base64"));
	});
	await context.addInitScript(tellPictures, UPLOADS);
	await context.route(UPLOADS, async (route) => {
		const bytes = kept.at(-1);
		if (route.request().method() !== "POST" || !bytes) {
			await route.fallback();
			return;
		}
		const id = idOf(kept.length);
		await route.fulfill({
			json: {
				animated: false,
				bytes: bytes.length,
				height: 512,
				id,
				type: "image/webp",
				url: `https://titan.tf/uploads/${id}.webp`,
				width: 512,
			},
		});
		console.log(`${name}: kept picture ${kept.length}, ${bytes.length} bytes`);
	});
	await context.route(KEPT, async (route) => {
		const [, id] = KEPT.exec(route.request().url());
		const body = kept[numberOf(id) - 1];
		await (body
			? route.fulfill({ body, contentType: "image/webp" })
			: route.fallback());
	});
}
