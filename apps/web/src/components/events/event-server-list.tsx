"use client";

import { serverPlaceCode } from "@hype/game-contract/server-places";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

import { Flag } from "@/components/core/flag";
import { locationOf } from "@/components/servers/locations";
import { modeOf } from "@/components/servers/modes";
import type { BrowserResponse, ServerView } from "@/components/servers/types";
import { regionName, serverName } from "@/components/servers/utils";
import { liveServers, noLiveText } from "@/components/social/live-servers";
import { api } from "@/lib/api-client";
import { serverBrowserKey } from "@/lib/live/query-keys";

const WHITESPACE_RE = /\s+/;

/** What a search matches: the name, place, region, mode, map and address. */
export function matches(server: ServerView, q: string): boolean {
	if (!q) {
		return true;
	}
	const fields = [
		serverName(server),
		serverPlaceCode(server),
		locationOf(serverPlaceCode(server))?.label,
		regionName(server.region),
		modeOf(server).label,
		server.state?.mapName,
		server.state?.map,
		server.address,
	];
	const text = fields.join(" ").toLowerCase();
	const words = q.toLowerCase().split(WHITESPACE_RE);
	return words.every((word) => text.includes(word));
}

function ServerRow({
	server,
	chosen,
	onPick,
}: {
	server: ServerView;
	chosen: boolean;
	onPick: () => void;
}) {
	const players = server.state?.players ?? 0;
	const slots = server.state?.slots ?? 0;
	return (
		<li>
			<button
				aria-pressed={chosen}
				className="flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-tint"
				onClick={onPick}
				type="button"
			>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-semibold text-sm">
						{serverName(server)}
					</span>
					<span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
						<Flag
							className="shrink-0"
							code={server.flagId || server.countryId}
						/>
						<span className="truncate">
							{serverPlaceCode(server) || "-"} · {modeOf(server).label} ·{" "}
							{server.state?.mapName || server.state?.map || "Loading map"}
						</span>
					</span>
				</span>
				<span className="shrink-0 font-mono font-semibold text-sm">
					{players}/{slots}
				</span>
			</button>
		</li>
	);
}

/** Every Titan server that is up, with a search. */
export function EventServerList({
	value,
	onPick,
}: {
	value: string;
	onPick: (address: string) => void;
}) {
	const [text, setText] = useState("");
	const { data = null, isPending } = useQuery({
		queryFn: () => api.get<BrowserResponse>("/api/servers"),
		queryKey: serverBrowserKey(""),
		retry: false,
	});
	const servers = liveServers(data).filter((s) => matches(s, text.trim()));
	let body: ReactNode;
	if (isPending) {
		body = <p className="p-2 text-muted-foreground text-sm">Loading servers</p>;
	} else if (liveServers(data).length === 0) {
		body = (
			<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
				{noLiveText(data)} Type the address in the Server IP box instead.
			</p>
		);
	} else if (servers.length === 0) {
		body = (
			<p className="rounded-lg bg-tint p-3 text-muted-foreground text-sm">
				No server matches that. Try a region, a mode or a map.
			</p>
		);
	} else {
		body = (
			<ul className="max-h-80 space-y-1 overflow-y-auto">
				{servers.map((server) => (
					<ServerRow
						chosen={server.address === value}
						key={server.id}
						onPick={() => onPick(server.address)}
						server={server}
					/>
				))}
			</ul>
		);
	}
	return (
		<div className="space-y-3">
			<Input
				aria-label="Find a server by name, region, mode or map"
				autoFocus
				onChange={(e) => setText(e.target.value)}
				placeholder="Name, region, mode or map"
				type="search"
				value={text}
			/>
			{body}
		</div>
	);
}
