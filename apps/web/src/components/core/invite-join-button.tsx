"use client";

import { buttonVariants } from "@hype/ui/components/button";
import { LogInIcon } from "lucide-react";

import { announceJoin } from "@/components/servers/announce-join";
import { useInGame } from "@/hooks/use-in-game";

/** Joins the server of the friend who sent the link: opens the game. */
export function InviteJoinButton({
	connectUrl,
	name,
}: {
	connectUrl: string;
	name: string;
}) {
	// The game's own browser cannot open a connect link.
	if (useInGame()) {
		return (
			<p className="text-sm">
				Type <code>!servers</code> in chat to go to this server.
			</p>
		);
	}
	return (
		<a
			className={buttonVariants({ className: "gap-2", size: "lg" })}
			href={connectUrl}
			onClick={announceJoin}
		>
			<LogInIcon aria-hidden="true" className="size-4 shrink-0" />
			<span className="truncate">Play with {name}</span>
		</a>
	);
}
