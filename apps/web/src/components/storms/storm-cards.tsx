"use client";

import type { StormsAnswer } from "@hype/contracts/overcharge-storm";
import Link from "next/link";

import { announceJoin } from "@/components/servers/announce-join";
import { NextStorm, STORM_ACTION } from "@/components/storms/next-storm";

/** The next Overcharge Storm (#1973) on /events; the button opens the servers. */
export function EventsStorm({ initial }: { initial: StormsAnswer | null }) {
	return (
		<NextStorm
			action={
				<Link className={STORM_ACTION} href="/servers">
					Join a server
				</Link>
			}
			initial={initial}
		/>
	);
}

/** The same on the server list: its button joins the best server for you. */
export function ServersStorm({ connectUrl }: { connectUrl: string | null }) {
	return (
		<NextStorm
			action={
				connectUrl ? (
					<a className={STORM_ACTION} href={connectUrl} onClick={announceJoin}>
						Join best server
					</a>
				) : null
			}
		/>
	);
}
