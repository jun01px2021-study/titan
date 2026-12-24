"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

import { isStaffPath } from "@/lib/staff-path";

/**
 * Keeps `data-staff-console` on <html> right while the player moves between
 * the site and the staff console, which has no site theme. The server writes
 * it on a page load (app/layout.tsx); this runs before the next page paints.
 */
export function StaffConsoleMark() {
	const staff = isStaffPath(usePathname());
	useLayoutEffect(() => {
		document.documentElement.toggleAttribute("data-staff-console", staff);
	}, [staff]);
	return null;
}
