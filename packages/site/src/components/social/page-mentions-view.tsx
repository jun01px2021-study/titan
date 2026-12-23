"use client";

import { pageLinksOf } from "@hype/contracts/link-cards";
import {
	PAGE_MENTION_MAX,
	type PageTarget,
	pageKey,
	pageTargetHref,
	pageTargetOf,
} from "@hype/contracts/page-mentions";
import type { Route } from "next";
import Link from "next/link";
import { type RefObject, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { PageCardView } from "./page-card";
import { PageName, usePageCard } from "./page-name";

interface PageSlot {
	key: number;
	page: PageTarget;
	slot: HTMLElement;
}

/** The pages of a text that get a card: each once, the first ten. */
function carded(html: string): PageTarget[] {
	const pages = new Map<string, PageTarget>();
	for (const href of pageLinksOf(html)) {
		const page = pageTargetOf(href);
		if (page) {
			pages.set(pageKey(page), page);
		}
	}
	return [...pages.values()].slice(0, PAGE_MENTION_MAX);
}

/** The page in the text: its name, linked; plain words when it is gone. */
function PagePill({ page }: { page: PageTarget }) {
	const { data } = usePageCard(page);
	const name = <PageName page={page} />;
	return data?.state === "gone" ? (
		<span className="page-mention">{name}</span>
	) : (
		<Link className="page-mention" href={pageTargetHref(page) as Route}>
			{name}
		</Link>
	);
}

/**
 * The mentioned pages of server HTML (`a.page-mention`, #1757): each link
 * becomes a pill with the page's name, and the cards follow the text. The
 * server's link says only what kind of page it is, and one in a spoiler
 * stays that way.
 */
export default function PageMentionsView({
	html,
	root,
}: {
	html: string;
	root: RefObject<HTMLElement | null>;
}) {
	const pages = useMemo(() => carded(html), [html]);
	const [slots, setSlots] = useState<PageSlot[]>([]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: new HTML has new links
	useEffect(() => {
		const found: PageSlot[] = [];
		const undo: (() => void)[] = [];
		const links =
			root.current?.querySelectorAll<HTMLElement>("a.page-mention") ?? [];
		for (const link of links) {
			const page = pageTargetOf(link.getAttribute("href") ?? "");
			if (page && !link.closest(".spoiler, .fm-spoiler")) {
				const slot = document.createElement("span");
				link.replaceWith(slot);
				undo.push(() => slot.replaceWith(link));
				found.push({ key: found.length, page, slot });
			}
		}
		setSlots(found);
		// The links go back, so the next run finds them again.
		return () => {
			for (const restore of undo) {
				restore();
			}
		};
	}, [html, root]);
	return (
		<>
			{slots.map(({ key, page, slot }) =>
				createPortal(<PagePill page={page} />, slot, String(key))
			)}
			{pages.length > 0 ? (
				<div className="mt-2 flex flex-col gap-2 empty:hidden">
					{pages.map((page) => (
						<PageCardView key={pageKey(page)} page={page} />
					))}
				</div>
			) : null}
		</>
	);
}
