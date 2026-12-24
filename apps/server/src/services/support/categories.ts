// Ticket category registry: the single source of truth for which group and
// queue a ticket category belongs to, and for the new-ticket form's optgroups
// (legacy support.php). Every category the site, the game plugins or the
// legacy import writes is listed here; a category that is not (a typo, a
// retired legacy name) falls into General, so no ticket is ever lost.
import type { BugArea } from "@hype/contracts/bug-reports";
import {
	applicationCategory,
	STAFF_POSITIONS,
} from "@hype/contracts/staff-applications";
import type { TicketCategoryGroup } from "@hype/contracts/support";
import {
	TICKET_GROUP_IDS,
	TICKET_GROUP_SECTIONS,
	type TicketGroupId,
	type TicketQueue,
} from "@hype/contracts/support-queues";

interface GroupDef {
	label: string;
	queue: TicketQueue;
}

export const TICKET_GROUPS: Record<TicketGroupId, GroupDef> = {
	applications: { label: "Applications", queue: "support" },
	bans: { label: "Bans", queue: "support" },
	bugs: { label: "Bugs", queue: "support" },
	exploits: { label: "Exploits", queue: "support" },
	general: { label: "General", queue: "support" },
	"map-bugs": { label: "Map bugs", queue: "maps" },
	"map-exploits": { label: "Map exploits", queue: "maps" },
	"map-requests": { label: "Map requests", queue: "maps" },
	payments: { label: "Payments & items", queue: "support" },
	reports: { label: "Player & content reports", queue: "support" },
};

/**
 * Categories whose records have their own staff section (#1363). Their
 * tickets stay the conversation, but no ticket queue lists or counts them.
 */
export const SECTION_CATEGORIES: readonly string[] = [
	"Sponsorship Request", // /admin/sponsorships
	...STAFF_POSITIONS.map(applicationCategory), // /admin/applications
];

/**
 * Ban appeals before they got their own records (#1629, ./ban-appeal-store.ts).
 * No ticket is made with it any more; the old ones were copied and are read
 * by nobody, so their numbers lead to the appeal instead.
 */
export const BAN_APPEAL_CATEGORY = "Appeal a Ban";

/** Groups whose records are bug reports (#1629, ./cases.ts), with their area. */
const BUG_GROUP_AREAS: Partial<Record<TicketGroupId, BugArea | null>> = {
	bugs: null,
	exploits: "exploits",
	"map-bugs": "maps",
	"map-exploits": "map-exploits",
};
export const BUG_GROUPS: readonly TicketGroupId[] = TICKET_GROUP_IDS.filter(
	(g) => g in BUG_GROUP_AREAS
);

/** The group whose records are player and content reports (#1629, ./cases.ts). */
export const REPORT_GROUP: TicketGroupId = "reports";

/** The area a bug report starts with; undefined when its category says none. */
export const bugAreaOf = (category: string): BugArea | undefined =>
	BUG_GROUP_AREAS[categoryGroup(category)] ?? undefined;

/** Areas staff keep to themselves: never filed on the public GitHub. */
export const EXPLOIT_AREAS = ["exploits", "map-exploits"] as const;

/** An exploit report, by its area or its category. */
export function isExploit(report: {
	bug?: { area?: string | null } | null;
	category: string;
}): boolean {
	const areas: readonly string[] = EXPLOIT_AREAS;
	return [report.bug?.area, bugAreaOf(report.category)].some(
		(area) => Boolean(area) && areas.includes(area as string)
	);
}

/** True for a category that lives in its own staff section. */
export const inOwnSection = (category: string): boolean =>
	SECTION_CATEGORIES.includes(category);

/** Where unknown categories go. */
export const FALLBACK_GROUP: TicketGroupId = "general";

/** Optgroups of the player's new-ticket form, in form order. */
const FORM_SECTIONS = {
	behaviour: "Behavioural Issues",
	bugs: "Bug Reports",
	exploits: "Exploits",
	gems: "Gems",
	other: "Other",
	plus: "Titan+",
	staff: "Staff Applications",
	titanium: "Titanium Items",
} as const;
type FormSection = keyof typeof FORM_SECTIONS;
const FORM_ORDER: readonly FormSection[] = [
	"behaviour",
	"bugs",
	"exploits",
	"plus",
	"gems",
	"titanium",
	"staff",
	"other",
];

interface CategoryDef {
	/** Offered on the new-ticket form in this optgroup (form order = list order). */
	form?: FormSection;
	group: TicketGroupId;
	name: string;
}

/**
 * Every known category. Entries with `form` are what players pick on the
 * new-ticket form, listed in form order; the rest are written by other flows
 * (reports, applications, orders, the in-game `!report` menu) or only exist on
 * imported legacy tickets.
 */
const CATEGORIES: readonly CategoryDef[] = [
	{ form: "behaviour", group: "reports", name: "Cheating" },
	{ form: "behaviour", group: "reports", name: "Griefing" },
	{ form: "behaviour", group: "reports", name: "Harrassment" },
	{ form: "behaviour", group: "reports", name: "Spam" },
	{ form: "behaviour", group: "reports", name: "Abusive Chat" },
	{ form: "behaviour", group: "reports", name: "Abuse of Power" },
	{ form: "bugs", group: "bugs", name: "General Bug" },
	{ form: "bugs", group: "bugs", name: "Website Bug" },
	{ form: "bugs", group: "bugs", name: "Forum Bug" },
	{ form: "bugs", group: "bugs", name: "Mann vs Machine Bug" },
	{ form: "bugs", group: "map-bugs", name: "Map Bug" },
	{ form: "exploits", group: "map-exploits", name: "Map Exploit" },
	{ form: "exploits", group: "exploits", name: "Gamebreaking Exploit" },
	{ form: "exploits", group: "exploits", name: "Website Exploit" },
	{ form: "exploits", group: "exploits", name: "Forum Exploit" },
	{ form: "plus", group: "payments", name: "Titan Plus Not Assigned" },
	{ form: "plus", group: "payments", name: "Missing Titan+ Payment" },
	{ form: "gems", group: "payments", name: "Recover a Failed Delivery" },
	{ form: "gems", group: "payments", name: "Missing Items" },
	{ form: "titanium", group: "payments", name: "Request for Titanium Item" },
	// No StaffApplication record, so it stays in Support (#1363).
	{ form: "staff", group: "general", name: "Applying for Staff Position" },
	{ form: "other", group: "general", name: "General" },
	{ form: "other", group: "payments", name: "Titan Plus" },
	{ form: "other", group: "payments", name: "Progression" },
	{ form: "other", group: "payments", name: "Items" },
	{ form: "other", group: "payments", name: "Gems" },
	{ form: "other", group: "general", name: "Forum" },
	{ form: "other", group: "general", name: "Website" },
	{ form: "other", group: "general", name: "Servers" },
	// In-game `!report` menu (@hype/game-contract REPORT_CATEGORIES).
	{ group: "bugs", name: "Server Bug" },
	{ group: "bugs", name: "Gamemode Bug" },
	{ group: "bugs", name: "Item/Loot Bug" },
	{ group: "bugs", name: "Quest Bug" },
	{ group: "general", name: "Other" },
	// Report and application forms, sponsored servers.
	{ group: "bugs", name: "Bug Report" },
	{ group: "reports", name: "Player Report" },
	{ group: "reports", name: "Report Post" },
	{ group: "reports", name: "Report Comment" },
	{ group: "reports", name: "Report Thread" },
	{ group: "reports", name: "Report Contract" },
	{ group: "reports", name: "Report Trade Post" },
	{ group: "reports", name: "Report Trade" },
	{ group: "reports", name: "Report Profile Theme" },
	{ group: "reports", name: "Report Profile Design" },
	{ group: "reports", name: "Report Message" },
	// "Moderator Application", "Admin Application", "Hero Application",
	// "Card designer Application".
	...STAFF_POSITIONS.map(
		(p): CategoryDef => ({
			group: "applications",
			name: applicationCategory(p),
		})
	),
	{ group: "applications", name: "Sponsorship Request" },
	{ group: "payments", name: "Sponsor Order" },
	// Old tickets only: appeals are in /admin/ban-appeals now.
	{ group: "bans", name: BAN_APPEAL_CATEGORY },
	// Imported legacy tickets only.
	{ group: "payments", name: "Missing Donation Records" },
	{ group: "bugs", name: "Item Bug" },
	{ group: "payments", name: "Startup Order" },
];

/**
 * Category name prefixes. Legacy maps.php filed map requests as tickets with
 * the category "Map Request (<type>)" (Map Addition / Update / Removal); new
 * map requests have their own collection (`MapRequest`, /admin/servers/maps).
 */
const CATEGORY_PREFIXES: readonly { group: TicketGroupId; prefix: string }[] = [
	{ group: "map-requests", prefix: "Map Request" },
];

const BY_NAME = new Map(CATEGORIES.map((c) => [c.name, c.group]));

/** Group of a ticket category (unknown categories: General). */
export function categoryGroup(category: string): TicketGroupId {
	const known = BY_NAME.get(category);
	if (known) {
		return known;
	}
	const prefixed = CATEGORY_PREFIXES.find((p) => category.startsWith(p.prefix));
	return prefixed?.group ?? FALLBACK_GROUP;
}

export const groupQueue = (group: TicketGroupId): TicketQueue =>
	TICKET_GROUPS[group].queue;

export const categoryQueue = (category: string): TicketQueue =>
	groupQueue(categoryGroup(category));

export const groupLabel = (group: TicketGroupId): string =>
	TICKET_GROUPS[group].label;

/** A group with its own admin section (#1363), out of the ticket queues. */
export const hasSection = (group: TicketGroupId): boolean =>
	Boolean(TICKET_GROUP_SECTIONS[group]);

/** Admin page of a ticket whose group has its own section, else null. */
export function ticketSectionHref(ticket: {
	category: string;
	number: number;
}): string | null {
	const section = TICKET_GROUP_SECTIONS[categoryGroup(ticket.category)];
	return section ? `${section}/${ticket.number}` : null;
}

/** Groups of a queue, in display order (sections left out). */
export const queueGroups = (queue: TicketQueue): TicketGroupId[] =>
	TICKET_GROUP_IDS.filter((g) => groupQueue(g) === queue && !hasSection(g));

/** What a group matches by name: exact category names and name prefixes. */
export interface GroupMembers {
	names: string[];
	prefixes: string[];
}

export function groupMembers(group: TicketGroupId): GroupMembers {
	return {
		names: CATEGORIES.filter((c) => c.group === group).map((c) => c.name),
		prefixes: CATEGORY_PREFIXES.filter((p) => p.group === group).map(
			(p) => p.prefix
		),
	};
}

/** Members of several groups at once. */
export function membersOf(groups: readonly TicketGroupId[]): GroupMembers {
	const all = groups.map(groupMembers);
	return {
		names: all.flatMap((m) => m.names),
		prefixes: all.flatMap((m) => m.prefixes),
	};
}

/** The queue that holds the fallback group (it matches by exclusion). */
export const FALLBACK_QUEUE: TicketQueue = groupQueue(FALLBACK_GROUP);

/** support.php new-ticket categories (optgroups), derived from the registry. */
export const TICKET_CATEGORY_GROUPS: readonly TicketCategoryGroup[] =
	FORM_ORDER.map((section) => ({
		label: FORM_SECTIONS[section],
		options: CATEGORIES.filter((c) => c.form === section).map((c) => c.name),
	}));

/** Categories a player may pick on the new-ticket form. */
export const TICKET_CATEGORIES: readonly string[] =
	TICKET_CATEGORY_GROUPS.flatMap((g) => g.options);
