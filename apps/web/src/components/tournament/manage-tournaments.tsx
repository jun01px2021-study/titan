"use client";

import { hasRole } from "@hype/auth/role-rank";
import { Button } from "@hype/ui/components/button";
import { SettingsIcon } from "lucide-react";
import Link from "next/link";

import { useMe } from "@/hooks/use-me";

/** The way to the staff page (#108), for admins only. */
export function ManageTournaments() {
	const { data: me } = useMe();
	return hasRole(me?.user.role, "admin") ? (
		<Button
			className="pointer-coarse:h-11 max-sm:h-11"
			nativeButton={false}
			render={<Link href="/admin/tournaments" />}
			variant="secondary"
		>
			<SettingsIcon aria-hidden /> Manage
		</Button>
	) : null;
}
