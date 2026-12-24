// Shapes of the staff console navigation (./admin-nav.ts), apart so the nav
// list itself stays under the file length limit. Import them from
// "@/config/admin-nav" as before; it re-exports them.
import type { Role } from "@hype/auth/role-rank";
import type { FeatureFlagKey } from "@hype/contracts/flag-registry";
import type { StaffQueueKey } from "@hype/contracts/staff-queues";
import type { LucideIcon } from "lucide-react";
import type { Route } from "next";

/** Work waiting for staff, counted by GET /api/admin/queues. */
export type AdminQueueKey = StaffQueueKey;

export interface AdminNavItem {
	description?: string;
	/** Hidden while this feature flag is off (`GET /api/core/flags`). */
	flag?: FeatureFlagKey;
	href: Route;
	icon: LucideIcon;
	/** More words the console search finds it by, such as an older name. */
	keywords?: string;
	/** Lowest role that sees the entry (the API enforces the same rule). */
	minRole: Role;
	/** Shows the number of waiting items beside the entry; several queues add up. */
	queue?: AdminQueueKey | readonly AdminQueueKey[];
	title: string;
}

export interface AdminNavGroup {
	/** The section in the phone bar and its More sheet (admin-nav-bar.ts). */
	icon: LucideIcon;
	items: AdminNavItem[];
	/** Has its own slot in the phone bar; the other sections sit behind More. */
	tab?: true;
	title: string;
}
