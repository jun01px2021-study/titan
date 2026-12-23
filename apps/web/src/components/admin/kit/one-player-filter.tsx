"use client";

// A staff list narrowed to one player by a link from their staff page
// (#1702): says whose rows these are, and gives the whole list back.
import type { AdminUserDetail } from "@hype/contracts/admin";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import Link from "next/link";

import { useListUrl } from "@/components/site/list-url";
import { PlayerLink } from "@/components/social/profile-hover";
import { api } from "@/lib/api-client";

import { staffPlayerHref } from "./person";

const LINK = "min-w-0 truncate font-medium hover:underline";

/** Whose rows the list shows, and a button that shows everybody's again. */
export function OnePlayerFilter({
	id,
	onClear,
}: {
	/** User id. */
	id: string;
	onClear: () => void;
}) {
	const { data } = useQuery({
		queryFn: () => api.get<AdminUserDetail>(`/api/admin/users/${id}`),
		queryKey: ["admin", "user", id],
	});
	const href = staffPlayerHref(id);
	const name = data?.profile?.name || data?.user.name || "one player";
	const steamId = data?.user.steamId;
	return (
		<div className="flex w-fit max-w-full items-center gap-1.5 rounded-lg bg-tint py-1 pr-1 pl-3 text-sm">
			<span className="shrink-0 text-muted-foreground">Only</span>
			{steamId ? (
				<PlayerLink className={LINK} href={href} steamId={steamId}>
					{name}
				</PlayerLink>
			) : (
				<Link className={LINK} href={href}>
					{name}
				</Link>
			)}
			<Button
				aria-label="Show every player"
				onClick={onClear}
				size="icon-xs"
				variant="ghost"
			>
				<XIcon />
			</Button>
		</div>
	);
}

/** The same for a list whose player is a plain param of the address. */
export function OnePlayerParam({ id, param }: { id: string; param: string }) {
	const { update } = useListUrl();
	return <OnePlayerFilter id={id} onClear={() => update({ [param]: null })} />;
}
