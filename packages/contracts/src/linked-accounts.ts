// Linked accounts (Discord, GitHub) and the Contributor badge: the rules the
// API, the website and the docs share. Pure, no zod.
import { TITLE_TONE_HEX, type TitleTone } from "./title-ids";

/** Accounts a player can link to their Steam account. Steam itself is the login. */
export const LINKED_ACCOUNT_PROVIDERS = ["discord", "github"] as const;
export type LinkedAccountProvider = (typeof LINKED_ACCOUNT_PROVIDERS)[number];

export const isLinkedAccountProvider = (
	value: string
): value is LinkedAccountProvider =>
	(LINKED_ACCOUNT_PROVIDERS as readonly string[]).includes(value);

export const LINKED_ACCOUNT_NAMES: Readonly<
	Record<LinkedAccountProvider, string>
> = { discord: "Discord", github: "GitHub" };

/**
 * Shown on the public profile until the owner says otherwise: a GitHub login
 * is public anyway, a Discord username is not.
 */
export const LINKED_ACCOUNT_SHOWN_BY_DEFAULT: Readonly<
	Record<LinkedAccountProvider, boolean>
> = { discord: false, github: true };

/** The GitHub organisation whose public repositories count. */
export const CONTRIBUTOR_GITHUB_ORG = "titantf";

/** The badge on the website and the chat tag in game. */
export const CONTRIBUTOR_NAME = "Contributor";
export const CONTRIBUTOR_TONE: TitleTone = "green";
/** RRGGBB of the in-game chat tag. */
export const CONTRIBUTOR_TAG_COLOR = TITLE_TONE_HEX[CONTRIBUTOR_TONE];

export interface ContributorRepo {
	commits: number;
	/** "titantf/titan". */
	repo: string;
}

/** "Contributor to titantf/titan (12 commits) and titantf/Weapon-Multipliers (1 commit)". */
export function contributorTooltip(repos: readonly ContributorRepo[]): string {
	const parts = repos.map(
		(r) => `${r.repo} (${r.commits} ${r.commits === 1 ? "commit" : "commits"})`
	);
	if (parts.length === 0) {
		return CONTRIBUTOR_NAME;
	}
	const list =
		parts.length === 1
			? parts[0]
			: `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
	return `Contributor to ${list}`;
}

/**
 * Where a Contributor shows the title (their choice, Settings > Connections):
 * - `auto`: the chip on their profile, and the chat tag in game while they
 *   hold no title of the day or region (those are won for a while, so they
 *   show first);
 * - `always`: the same chip, and the chat tag in game even over a won title;
 * - `off`: no chip and no chat tag.
 * The title itself is never taken away by this choice.
 */
export const CONTRIBUTOR_TITLE_MODES = ["auto", "always", "off"] as const;
export type ContributorTitleMode = (typeof CONTRIBUTOR_TITLE_MODES)[number];
export const CONTRIBUTOR_TITLE_DEFAULT: ContributorTitleMode = "auto";

export const CONTRIBUTOR_TITLE_LABELS: Readonly<
	Record<ContributorTitleMode, string>
> = {
	always: "Always wear it",
	auto: "Wear it when I hold no other title",
	off: "Don't wear it",
};

export const contributorTitleMode = (
	value: string | null | undefined
): ContributorTitleMode =>
	(CONTRIBUTOR_TITLE_MODES as readonly string[]).includes(value ?? "")
		? (value as ContributorTitleMode)
		: CONTRIBUTOR_TITLE_DEFAULT;
