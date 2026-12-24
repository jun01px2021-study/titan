import { blogDraftHref } from "@hype/contracts/blog-drafts";
import type { BlogDraftRow } from "@hype/contracts/blog-drafts-schemas";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/site/relative-time";

import { DraftStatus } from "./draft-status";

function Row({ draft }: { draft: BlogDraftRow }) {
	return (
		<Link
			className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 rounded-xl bg-card p-4 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
			href={blogDraftHref(draft.id) as Route}
		>
			<span className="min-w-0 flex-1 space-y-1">
				<span className="block break-words font-medium">{draft.title}</span>
				{draft.status === "rejected" && draft.rejectReason ? (
					<span className="line-clamp-2 break-words text-sm">
						{draft.rejectReason}
					</span>
				) : null}
				<span className="block text-muted-foreground text-xs">
					<RelativeTime date={draft.updatedAt} prefix="Changed" withTitle />
				</span>
			</span>
			<DraftStatus status={draft.status} />
		</Link>
	);
}

/** A writer's posts, last changed first. Each opens on its own page. */
export function DraftList({ drafts }: { drafts: readonly BlogDraftRow[] }) {
	return (
		<ul className="grid gap-3">
			{drafts.map((draft) => (
				<li key={draft.id}>
					<Row draft={draft} />
				</li>
			))}
		</ul>
	);
}
