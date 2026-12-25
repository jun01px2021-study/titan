// Test data of moving avatars with Unusual effects (#1996) for the Web shots
// workflow, the set "avatar-crowd". The feed (/activity, "refetch" first) has 50
// posts of 50 players, each with a moving avatar that is a file of its own and
// one of the effects of "worn-unusuals". The comments of a post and the chat get
// the same avatars on whoever wrote there. The avatar is a real one: the first
// that moves on the live site now, its files read once and shown as copies.

import { chat } from "./web-shots-chat.mjs";
import { copyOf } from "./web-shots-kept-pictures.mjs";
import { EFFECTS, testPost } from "./web-shots-worn-avatar.mjs";

const CROWD = 50;
/** Ids no titan.tf player has. */
const CROWD_STEAM_ID = "765611999999999";
/** Pages that list many players. */
const PAGES = [
	"https://titan.tf/activity",
	"https://titan.tf/leaderboards/career",
	"https://titan.tf/players",
];
const MEDIA = "https://media.titan.tf";
/** The address of an avatar that moves (packages/contracts/src/avatar-look.ts). */
const MOVING =
	/looks\/([0-9a-f]{32})\/((?:red|blu)-[a-z0-9-]+)\.([0-9a-f]{32})-(\d+-\d+)\.webp/;
/** Any file of it: the cut, the sheet, the small sheet. */
const FILES = /^https:\/\/media\.titan\.tf\/(looks|uploads)\//;
const ID = /[0-9a-f]{32}/g;
const PREFIX = 30;

async function findMoving() {
	for (const page of PAGES) {
		// biome-ignore lint/performance/noAwaitInLoops: the next page only when this one has none
		const html = await fetch(page).then((answer) => answer.text());
		const found = MOVING.exec(html);
		if (found) {
			const [, upload, look, sheet, film] = found;
			return { film, look, sheet, upload };
		}
	}
	throw new Error(`no moving avatar on ${PAGES.join(", ")}`);
}

/** Which copy a player gets: always the same one. */
const copyFor = (steamId) => Number(BigInt(steamId) % 200n);

export const avatarCrowd = (viewer) => () => {
	let moving = null;
	const lookOf = (index) => ({
		avatar: `${MEDIA}/looks/${copyOf(moving.upload, index)}/${moving.look}.${copyOf(moving.sheet, index)}-${moving.film}.webp`,
		flair: { unusual: EFFECTS[index % EFFECTS.length] },
	});
	/** The same answer, every player in it with a moving avatar and an effect. */
	const dressed = (value) => {
		if (Array.isArray(value)) {
			return value.map(dressed);
		}
		if (!value || typeof value !== "object") {
			return value;
		}
		const own = Object.fromEntries(
			Object.entries(value).map(([key, part]) => [key, dressed(part)])
		);
		return typeof own.avatar === "string" && Number(own.steamId) > 0
			? { ...own, ...lookOf(copyFor(own.steamId)) }
			: own;
	};
	const chatReads = Object.fromEntries(
		Object.entries(chat(viewer)().reads).map(([path, read]) => [
			path,
			(...args) => dressed(read(...args)),
		])
	);
	return {
		reads: {
			...chatReads,
			"/api/social/feed": (live) => ({
				...live,
				items: Array.from({ length: CROWD }, (_, index) => {
					const { author, ...post } = testPost(
						live.items[0],
						viewer,
						`Test post ${index + 1}`,
						{}
					);
					return {
						...post,
						author: {
							...author,
							...lookOf(index),
							id: `test-player-${index}`,
							steamId: `${CROWD_STEAM_ID}${index + 10}`,
						},
						id: `test-post-${index}`,
					};
				}),
				nextCursor: null,
				pinned: [],
			}),
			"/api/social/posts/*": dressed,
		},
		setUp: async (context, name) => {
			moving = await findMoving();
			console.log(`${name}: moving avatar found, ${moving.film}`);
			const originals = new Map(
				[moving.upload, moving.sheet].map((id) => [id.slice(0, PREFIX), id])
			);
			const files = new Map();
			await context.route(FILES, async (route) => {
				const address = route
					.request()
					.url()
					.replace(ID, (id) => originals.get(id.slice(0, PREFIX)) ?? id);
				if (!files.has(address)) {
					files.set(
						address,
						fetch(address).then(async (answer) => ({
							body: Buffer.from(await answer.arrayBuffer()),
							contentType: answer.headers.get("content-type") ?? "image/webp",
							status: answer.status,
						}))
					);
				}
				await route.fulfill(await files.get(address)).catch(() => undefined);
			});
		},
		writes: [],
	};
};
