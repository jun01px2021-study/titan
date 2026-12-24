// Test data of a pose on a player's own avatar (#1969) for the Web shots
// workflow. "worn-pose", with "refetch" first: the made-up player of
// "wardrobe-looks" has a Titan 3D avatar from before avatars had poses and
// wears a taunt. The page draws the avatar again by itself, and the first post
// of /activity is theirs. On /loadout/website they can put another pose on, or
// take it off; they own one of each kind. "worn-pose-steam" starts from a Steam
// picture, so the page asks first. "worn-pose-crowd" gives /activity 50 posts of
// 50 players with that avatar, each a file of its own; "worn-still-crowd" is the
// same without the film, as avatars were before. The first line of the mini
// chat is theirs too (its steps: web-shots-chat.mjs).

import { chat } from "./web-shots-chat.mjs";
import { copyOf } from "./web-shots-kept-pictures.mjs";
import { wardrobeLooks } from "./web-shots-wardrobe.mjs";
import { testPost } from "./web-shots-worn-avatar.mjs";

const VIEWER = "/api/core/viewer";
const WARDROBE = "/api/wardrobe";
/** One of these is worn at a time (packages/contracts/src/poses.ts). */
const POSES = ["stance", "taunt", "avatar"];
const CROWD = 50;
/** Ids no titan.tf player has. */
const CROWD_STEAM_ID = "765611999999999";
/** The lines of the global chat. */
const CHAT = "/api/chat/channels/global";
const CHOICE = /^\/api\/core\/avatar$/;

/** The address of a drawn picture, as packages/contracts/src/avatar-look.ts
 * writes it. */
function addressOf({ motion, team, upload }, copy = 0) {
	const film = motion
		? `.${copyOf(motion.upload, copy)}-${motion.frames}-${motion.ms / 100}`
		: "";
	return `https://titan.tf/looks/${copyOf(upload, copy)}/${team}-wall${film}.webp`;
}

/** The set for one signed-in test player. */
export const wornPose =
	(viewer, { crowd = "", steam = false } = {}) =>
	() => {
		const base = wardrobeLooks(viewer, { all: true })();
		/** The avatar that was saved last; null until the page has drawn one. */
		let saved = null;
		const worn = () => {
			const { equipped } = base.reads[WARDROBE]({ items: [] });
			return Object.fromEntries(
				Object.entries(equipped).filter(([kind]) => POSES.includes(kind))
			);
		};
		const picture = () => (saved ? addressOf(saved) : "");
		const choice = () => ({
			avatar: picture(),
			kind: saved || !steam ? "loadout" : "steam",
			paint: null,
			steamAvatar: "",
			tfClass: saved?.tfClass ?? (steam ? null : "soldier"),
		});
		const due = () => {
			const act = Object.values(worn()).join(" ");
			// The page adds the number of its camera to the pose (wornPose).
			const drawn = saved?.act?.split(" ")[0];
			return choice().kind === "loadout" && drawn !== act
				? { avatarDue: { act, tfClass: choice().tfClass, wardrobe: worn() } }
				: {};
		};
		const post = (item) => {
			const { author, ...rest } = testPost(item, viewer, "Test post", {});
			return { ...rest, author: { ...author, avatar: picture() } };
		};
		const { [VIEWER]: _viewer, ...chatReads } = chat(viewer)().reads;
		const chatLines = () => {
			const { items, ...rest } = chatReads[CHAT]();
			const [first, ...others] = items;
			const author = { ...first.author, avatar: picture() };
			return { ...rest, items: [{ ...first, author }, ...others] };
		};
		const crowdPost = (item, index) => {
			const look = crowd === "still" ? { ...saved, motion: null } : saved;
			const { author, ...rest } = post(item);
			return {
				...rest,
				author: {
					...author,
					avatar: saved ? addressOf(look, index) : "",
					id: `test-player-${index}`,
					steamId: `${CROWD_STEAM_ID}${index + 10}`,
				},
				id: `test-post-${index}`,
			};
		};
		return {
			...base,
			keepsPictures: true,
			reads: {
				...base.reads,
				...chatReads,
				[CHAT]: chatLines,
				"/api/core/avatar": choice,
				[VIEWER]: () => {
					const me = base.reads[VIEWER]();
					return {
						...me,
						...due(),
						profile: { ...me.profile, avatar: picture() },
						user: { ...me.user, image: picture() || null },
					};
				},
				"/api/social/feed": (live) =>
					crowd
						? {
								...live,
								items: Array.from({ length: CROWD }, (_, index) =>
									crowdPost(live.items[0], index)
								),
								nextCursor: null,
								pinned: [],
							}
						: {
								...live,
								items: live.items.map((item, index) =>
									index === 0 ? post(item) : item
								),
							},
			},
			writes: [
				...base.writes,
				{
					answer: (_match, body) => {
						saved = body;
						return choice();
					},
					method: "PUT",
					path: CHOICE,
				},
			],
		};
	};
