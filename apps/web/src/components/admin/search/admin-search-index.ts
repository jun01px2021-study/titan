// What the console search finds without asking the server (#1126): every
// staff page the viewer may open (config/admin-nav.ts) and the admin
// settings, each with the #anchor of its row so the search can jump
// straight to it and light it up (lib/reveal-anchor.ts).
import { hasRole, type Role } from "@hype/auth/role-rank";
import {
	FEATURE_FLAG_KEYS,
	FEATURE_FLAGS,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";
import {
	BellRingIcon,
	type LucideIcon,
	MegaphoneIcon,
	ToggleRightIcon,
} from "lucide-react";

import { visibleAdminNavGroups } from "@/config/admin-nav";

import type { LocalEntry } from "./admin-search-match";

export interface ConsoleEntry extends LocalEntry {
	icon: LucideIcon;
}

/** The id of a feature flag's row on /admin/flags. */
export const flagAnchor = (key: string): string => `flag-${key}`;

interface AdminSetting {
	anchor: string;
	icon: LucideIcon;
	keywords: string;
	minRole: Role;
	page: string;
	sub: string;
	title: string;
}

/** Settings drawn by their own forms, with the id of the field to land on. */
const FORM_SETTINGS: AdminSetting[] = [
	{
		anchor: "global-title",
		icon: BellRingIcon,
		keywords: "alert banner notice pill right column every page",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · the card shown on every page",
		title: "Global alert",
	},
	{
		anchor: "home-title",
		icon: BellRingIcon,
		keywords: "alert banner notice home page",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · the second card on the home page",
		title: "Home alert",
	},
	{
		anchor: "promo-renown",
		icon: BellRingIcon,
		keywords: "promotion cross promo renown switch",
		minRole: "admin",
		page: "/admin/alerts",
		sub: "Alerts · cross-promotion switch",
		title: "Renown promotion",
	},
	{
		anchor: "dc-channel",
		icon: MegaphoneIcon,
		keywords: "discord announce announcement webhook embed post",
		minRole: "mod",
		page: "/admin/discord",
		sub: "Discord · post an announcement",
		title: "Discord announcement",
	},
];

const CLAUSE_END = /[:.]/u;

/** The first clause of a flag's description: what it switches. */
const flagSummary = (text: string): string => text.split(CLAUSE_END)[0] ?? text;

/** Every page and setting the viewer's role may open, pages first. */
export function consoleEntries(
	role: string | null | undefined,
	flags: FeatureFlags
): ConsoleEntry[] {
	const pages = visibleAdminNavGroups(role, flags).flatMap((group) =>
		group.items.map((item) => ({
			href: item.href as string,
			icon: item.icon,
			keywords: "page",
			sub: [group.title, item.description].filter(Boolean).join(" · "),
			title: item.title,
		}))
	);
	const forms = FORM_SETTINGS.filter((s) => hasRole(role, s.minRole)).map(
		(s) => ({
			href: `${s.page}#${s.anchor}`,
			icon: s.icon,
			keywords: `setting ${s.keywords}`,
			sub: s.sub,
			title: s.title,
		})
	);
	const flagRows = hasRole(role, "admin")
		? FEATURE_FLAG_KEYS.map((key) => ({
				href: `/admin/flags#${flagAnchor(key)}`,
				icon: ToggleRightIcon,
				keywords: `setting feature flag switch ${FEATURE_FLAGS[key].description}`,
				sub: `Feature flag · ${flagSummary(FEATURE_FLAGS[key].description)}`,
				title: key,
			}))
		: [];
	return [...pages, ...forms, ...flagRows];
}
