// Poses: everything a player's figure does on the site (#1968). They are stored
// as the three kinds they were sold as, so ids, owned copies, trades and worn
// looks stay as they are; players see one kind with two groups.
import type { SiteItemKind } from "./site-items";

/** What the site lists the three stored kinds as. */
export const POSE_KIND = "pose";

/** The stored kinds. One is worn at a time: they are all what a figure does. */
export const POSE_KINDS = [
	"stance",
	"taunt",
	"avatar",
] as const satisfies readonly SiteItemKind[];
export type PoseKind = (typeof POSE_KINDS)[number];

export type PoseGroupId = "moving" | "still";

/** What a list of the shop narrows to: all poses, or one group of them. */
export const POSE_FILTERS = [
	POSE_KIND,
	"still",
	"moving",
] as const satisfies readonly (PoseGroupId | typeof POSE_KIND)[];
export type PoseFilter = (typeof POSE_FILTERS)[number];

export interface PoseGroup {
	id: PoseGroupId;
	kinds: readonly PoseKind[];
	label: string;
}

/** The two groups, in the order lists have them. */
export const POSE_GROUPS: readonly PoseGroup[] = [
	{ id: "still", kinds: ["stance"], label: "Still" },
	{ id: "moving", kinds: ["taunt", "avatar"], label: "Moving" },
];

export const isPoseKind = (kind: string | null | undefined): kind is PoseKind =>
	POSE_KINDS.some((pose) => pose === kind);

/** The group of a stored kind; undefined for a kind that is no pose. */
export const poseGroupOf = (kind: string): PoseGroup | undefined =>
	POSE_GROUPS.find(({ kinds }) => kinds.some((pose) => pose === kind));

/** The stored kinds behind "pose", "still" or "moving"; none for others. */
export const poseKindsOf = (kind: string): readonly PoseKind[] =>
	kind === POSE_KIND
		? POSE_KINDS
		: (POSE_GROUPS.find(({ id }) => id === kind)?.kinds ?? []);

/** The kind lists show for a stored one: "pose" for the three, else itself. */
export const listedKind = <K extends string>(kind: K): K | typeof POSE_KIND =>
	isPoseKind(kind) ? POSE_KIND : kind;
