"use client";

import { hasRole } from "@hype/auth/role-rank";
import { petsShownTo } from "@hype/contracts/pets";

import { useMe } from "@/hooks/use-me";
import { roleOf } from "@/lib/staff-role";

/** Pets (#1608) are for staff only until they are public. */
export function usePetsShown(): boolean {
	const { data: me } = useMe();
	return petsShownTo(hasRole(roleOf(me), "mod"));
}
