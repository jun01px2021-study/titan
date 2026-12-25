"use client";

import { Card } from "@hype/ui/components/card";
import { ChevronRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import {
	NoSettingsMatch,
	queryInUrl,
	SettingsSearchBox,
	writeQuery,
} from "@/components/core/settings-search-box";
import { useMe } from "@/hooks/use-me";
import { anchorOf, reveal } from "@/lib/reveal-anchor";

import { settingEntries } from "./admin-search-index";
import { matchEntries } from "./admin-search-match";

/** Most settings listed at once. */
const LIMIT = 30;

/**
 * The search over every admin setting, at the top of the admin settings
 * pages (#1126), the same pattern as the player's settings search: while
 * something is typed its results stand in for the page, and picking one
 * opens its page and lights the setting up. It reads the list the console
 * search reads (admin-search-index.ts), cut to the viewer's role.
 */
export function AdminSettingsSearch({ children }: { children: ReactNode }) {
	const router = useRouter();
	const { data: me } = useMe();
	const role = me?.user?.role;
	const access = me?.staffAccess;
	const input = useRef<HTMLInputElement>(null);
	const stop = useRef<(() => void) | undefined>(undefined);
	const [query, setQuery] = useState("");
	const entries = useMemo(() => settingEntries(role, access), [role, access]);
	const found = matchEntries(entries, query, LIMIT);
	const searching = query.trim() !== "";
	const [first] = found;

	// The query of the address now shown (Back, Forward, a shared link), or
	// the setting it points at.
	useEffect(() => {
		const sync = () => setQuery(queryInUrl());
		sync();
		const anchor = anchorOf(window.location.hash);
		if (anchor) {
			stop.current = reveal({ anchor: decodeURIComponent(anchor) });
		}
		window.addEventListener("popstate", sync);
		return () => {
			window.removeEventListener("popstate", sync);
			stop.current?.();
		};
	}, []);

	const change = (next: string) => {
		setQuery(next);
		writeQuery(next.trim() ? next : "");
	};
	/** Its row is shown and lit, here or once the page it is on has drawn it. */
	const picked = (href: string) => {
		setQuery("");
		stop.current?.();
		if (href.startsWith(`${window.location.pathname}#`)) {
			stop.current = reveal({ anchor: anchorOf(href) });
		} else {
			reveal({ anchor: anchorOf(href) });
		}
	};

	return (
		<div className="space-y-6">
			<SettingsSearchBox
				inputRef={input}
				onChange={change}
				onEnter={
					first
						? () => {
								picked(first.href);
								router.push(first.href as Route);
							}
						: undefined
				}
				query={query}
			/>
			<p aria-live="polite" className="sr-only" role="status">
				{searching
					? `${found.length} ${found.length === 1 ? "setting" : "settings"}`
					: ""}
			</p>
			{searching && found.length === 0 ? (
				<NoSettingsMatch
					hint="Try another word, like alert, webhook, tickets or the name of a flag."
					onClear={() => {
						change("");
						input.current?.focus();
					}}
					query={query}
				/>
			) : null}
			{searching && found.length > 0 ? (
				<Card className="gap-0 py-2" size="sm">
					<ul aria-label="Settings found" className="px-1.5">
						{found.map((entry) => (
							<li key={entry.href}>
								<Link
									className="flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
									href={entry.href as Route}
									onClick={() => picked(entry.href)}
								>
									<entry.icon
										aria-hidden
										className="size-4 shrink-0 text-muted-foreground"
									/>
									<span className="min-w-0 flex-1">
										<span className="block break-words font-medium text-sm">
											{entry.title}
										</span>
										{entry.sub ? (
											<span className="line-clamp-2 block text-muted-foreground text-xs">
												{entry.sub}
											</span>
										) : null}
									</span>
									<ChevronRightIcon
										aria-hidden
										className="size-4 shrink-0 text-muted-foreground"
									/>
								</Link>
							</li>
						))}
					</ul>
				</Card>
			) : null}
			<div className="min-w-0 space-y-8" hidden={searching}>
				{children}
			</div>
		</div>
	);
}
