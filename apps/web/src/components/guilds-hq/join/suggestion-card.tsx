"use client";

import { Button } from "@hype/ui/components/button";
import { CheckIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { GuildEst } from "@/components/guilds/guild-est";
import { useGuildAction } from "@/components/guilds/use-guild-action";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { api } from "@/lib/api-client";

import { GuildBanner } from "../banner/guild-banner";
import { TagPlate } from "../parts";
import type { BoardRow } from "../types";

/** One guild that takes members: its banner, place, room left and the button. */
export function Suggestion({
	asked,
	row,
	signedIn,
}: {
	/** The viewer asked to join and an officer has not answered yet. */
	asked: boolean;
	row: BoardRow;
	signedIn: boolean;
}) {
	const router = useRouter();
	const { guild } = row;
	const open = row.joinMode === "open";
	const path = encodeURIComponent(guild.tag);
	const join = useGuildAction(() => api.post(`/api/guilds/${path}/join`), {
		onDone: () => {
			if (open) {
				router.push(`/guilds/${path}` as Route);
			}
		},
		success: open
			? `Welcome to [${guild.tag}].`
			: "Request sent. An Officer will answer it.",
	});
	let action: ReactNode = (
		<Button
			busy={join.isPending}
			className="w-full"
			onClick={() => join.mutate()}
		>
			{open ? `Join ${guild.tag}` : `Ask to join ${guild.tag}`}
		</Button>
	);
	if (!signedIn) {
		action = <SteamSignInButton className="w-full" label="Sign in to join" />;
	} else if (asked) {
		action = (
			<p className="flex h-9 items-center justify-center gap-1.5 font-semibold text-sm text-success">
				<CheckIcon aria-hidden="true" className="size-4" />
				Request sent
			</p>
		);
	}
	return (
		<li className="flex flex-col gap-4 rounded-2xl bg-card p-4">
			<div className="flex items-start gap-4">
				<GuildBanner
					className="-mt-4 w-14 drop-shadow"
					flag={guild}
					size="md"
				/>
				<div className="min-w-0 flex-1">
					<h3 className="truncate font-display font-extrabold text-xl uppercase leading-tight">
						<Link
							className="hover:underline"
							href={`/guilds/${path}` as Route}
							prefetch={false}
						>
							{guild.name}
						</Link>
					</h3>
					<p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
						<TagPlate flag={guild} tag={guild.tag} />
						<GuildEst
							className="text-muted-foreground text-xs"
							createdAt={row.createdAt}
						/>
					</p>
					<dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
						<div>
							<dt className="text-muted-foreground">This season</dt>
							<dd className="font-display font-extrabold text-xl leading-tight">
								{row.position === null ? "New" : `#${row.position}`}
							</dd>
						</div>
						<div>
							<dt className="text-muted-foreground">Members</dt>
							<dd className="font-display font-extrabold text-xl tabular-nums leading-tight">
								{row.memberCount}
								<span className="font-normal font-sans text-muted-foreground text-xs">
									{" "}
									of {row.seats}
								</span>
							</dd>
						</div>
					</dl>
				</div>
			</div>
			<div className="mt-auto">{action}</div>
		</li>
	);
}
