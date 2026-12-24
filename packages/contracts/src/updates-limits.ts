/**
 * Updates hub (/updates): the zod-free constants and labels shared by the
 * server, the web pages and the importers. Shapes live in ./updates.
 */
import type { ListOption } from "./list-options";

/**
 * What an entry is. Staff pick `new`, `fix`, `promo` or `update`; the others
 * are what the old posts were filed as.
 */
export const UPDATE_TYPES = [
	"announcement",
	"blog",
	"patch",
	"event",
	"update",
	"promo",
	"new",
	"fix",
] as const;
export type UpdateType = (typeof UPDATE_TYPES)[number];

/** The labels players see and filter by. Any other type shows no label. */
export const UPDATE_LABELS = [
	{ label: "New", value: "new" },
	{ label: "Fix", value: "fix" },
	{ label: "Promo", value: "promo" },
] as const satisfies readonly ListOption<UpdateType>[];
export type UpdateLabel = (typeof UPDATE_LABELS)[number]["value"];

/** The label of a type, or null when it has none. */
export const updateLabel = (type: UpdateType): string | null =>
	UPDATE_LABELS.find(({ value }) => value === type)?.label ?? null;

/** Where an entry came from. Import key: (kind, id). */
export const UPDATE_SOURCE_KINDS = [
	"steam",
	"hype-blog",
	"hype-patches",
	"hype-events",
	"hype-pages",
	"in-game",
	"titan",
	"github",
	"legacy",
] as const;
export type UpdateSourceKind = (typeof UPDATE_SOURCE_KINDS)[number];

/** Label of the source line on the entry page. */
export const UPDATE_SOURCE_LABELS: Record<UpdateSourceKind, string> = {
	github: "GitHub",
	"hype-blog": "Blog",
	"hype-events": "Events",
	"hype-pages": "titan.tf",
	"hype-patches": "titan.tf",
	"in-game": "titan.tf",
	legacy: "Old titan.tf",
	steam: "Steam group",
	titan: "titan.tf",
};

/** Existing hype records an entry can point at (it shows their content). */
export const UPDATE_REF_KINDS = [
	"blog",
	"patch",
	"event",
	"calendar",
	"advent",
	"secret-santa",
	"page",
] as const;
export type UpdateRefKind = (typeof UPDATE_REF_KINDS)[number];

/** Media kinds kept on the site's own storage. */
export const UPDATE_MEDIA_KINDS = ["image", "emoticon"] as const;
export type UpdateMediaKind = (typeof UPDATE_MEDIA_KINDS)[number];

/** The order of the timeline. A search lists by relevance instead. */
export const UPDATES_SORTS = [
	{ label: "Newest first", value: "newest" },
	{ label: "Oldest first", value: "oldest" },
] as const satisfies readonly ListOption[];
export type UpdatesSort = (typeof UPDATES_SORTS)[number]["value"];
export const DEFAULT_UPDATES_SORT: UpdatesSort = "newest";

/** The places that show the list: the site's page and the Titan Launcher. */
export const UPDATE_LISTS = ["site", "launcher"] as const;
export type UpdateList = (typeof UPDATE_LISTS)[number];

/** Cards per hub page. */
export const UPDATES_PAGE_SIZE = 24;
/** Longest search term the hub accepts. */
export const UPDATES_QUERY_MAX = 100;
/** Longest summary (one line of plain text). */
export const UPDATE_SUMMARY_MAX = 200;
/** Longest slug. */
export const UPDATE_SLUG_MAX = 96;
/** Items in the RSS feed. */
export const UPDATES_RSS_LIMIT = 50;

/** The body format: the site's rich text dialect (Markdown + legacy tags). */
export const UPDATE_BODY_FORMAT = "rich-text";

/** A slug: lower-case words and digits joined by single hyphens. */
export const UPDATE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Site path of an entry. */
export const updatePath = (slug: string): string => `/updates/${slug}`;
