// What the sample posts of the announcement preview are made of.
import type {
	AuthorSummary,
	FeedPost,
	SystemEvent,
} from "@/components/social/types";

export const author = (name: string, n: number): AuthorSummary => ({
	avatar: "",
	badge: null,
	id: `sample-${n}`,
	legacyId: null,
	level: 10 + n,
	name,
	nameColor: "",
	plus: false,
	role: "user",
	steamId: `765611980000000${String(n).padStart(2, "0")}`,
	username: null,
});

/**
 * A post's items: one of each quality, and past five only counted. `first` is
 * how many the first tile stands for.
 */
export const items = (count: number, first = 1): SystemEvent["items"] => ({
	list: ["Mythic", "Legendary", "Epic", "Rare", "Uncommon"]
		.slice(0, count - first + 1)
		.map((quality, index) => ({
			...(index === 0 && first > 1 && { count: first }),
			fn: "",
			href: "/items",
			id: "",
			image: "/art/items/juggernaut-disc.webp",
			name: `${quality} Juggernaut Disc`,
			quality,
			type: "Consumable",
		})),
	more: Math.max(0, count - first - 4),
});

const MINUTE = 60_000;
const START = Date.UTC(2026, 10, 29, 12);

export const post = (
	n: number,
	kind: string,
	event: SystemEvent | null,
	by: string | null = null,
	extra: Partial<FeedPost> = {}
): FeedPost => ({
	author: by ? author(by, n) : null,
	canDelete: false,
	canEdit: false,
	canModerate: false,
	canReport: false,
	commentCount: n % 4,
	createdAt: new Date(START - n * 37 * MINUTE).toISOString(),
	deleted: 0,
	editedAt: null,
	event,
	html: "",
	id: `sample${String(n).padStart(2, "0")}`,
	kind,
	likeCount: (n * 7) % 23,
	liked: false,
	message: "",
	news: null,
	subscribed: false,
	...extra,
});
