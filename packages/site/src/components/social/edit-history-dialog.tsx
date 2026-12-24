"use client";

// Every version of a post, comment, forum thread or reply (#908), newest
// first, each with what changed since the one before it. A dialog on desktop,
// the bottom drawer on phones (the site Dialog does both).
import { plainMentions } from "@hype/contracts/mentions";
import type {
	EditHistory,
	EditTarget,
	EditVersion,
} from "@hype/contracts/revisions";
import { Badge } from "@hype/ui/components/badge";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { QueryView } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { splitPictures } from "@/lib/picture-attachments";
import { type DiffPart, diffWords } from "@/lib/text-diff";
import { AuthorAvatar } from "./author";
import { TimeAgo } from "./time-ago";

const NOUN: Record<EditTarget, string> = {
	comment: "comment",
	post: "post",
	reply: "reply",
	thread: "thread",
};

/** Layout only, never shown. */
const SAMPLE: EditHistory = {
	deleted: false,
	versions: ["Anyone up for a round tonight?", "Anyone up for a game?"].map(
		(message, i) => ({
			at: "2026-01-01T00:00:00.000Z",
			current: i === 1,
			editor: { avatar: "", id: String(i), name: "Player name" },
			message,
			moderator: false,
			quick: false,
			title: null,
		})
	),
};

function Part({ part }: { part: DiffPart }) {
	if (part.kind === "added") {
		return (
			<ins className="rounded-xs bg-success/15 text-success no-underline">
				{part.text}
			</ins>
		);
	}
	if (part.kind === "removed") {
		return (
			<del className="rounded-xs bg-destructive/10 text-destructive">
				{part.text}
			</del>
		);
	}
	return part.text;
}

/** `after`, with what changed since `before` marked (null: the first text). */
function Changes({ after, before }: { after: string; before: string | null }) {
	return before === null
		? after
		: diffWords(before, after).map((part) => (
				<Part key={part.at} part={part} />
			));
}

const read = (version: EditVersion) => {
	const { text, urls } = splitPictures(version.message);
	return { text: plainMentions(text), urls };
};

/** The pictures of a version; one it took out stays, faded and struck. */
function Pictures({ now, old }: { now: string[]; old: string[] }) {
	const urls = [...new Set([...now, ...old])];
	if (urls.length === 0) {
		return null;
	}
	return (
		<ul className="mt-2 flex flex-wrap gap-2">
			{urls.map((url) => {
				const gone = !now.includes(url);
				return (
					<li className="space-y-1" key={url}>
						{/* biome-ignore lint/performance/noImgElement: the player's own upload, shown small */}
						<img
							alt={gone ? "Removed attachment" : "Attachment"}
							className={cn(
								"size-20 rounded-lg bg-muted object-cover",
								gone && "opacity-40 grayscale"
							)}
							height={80}
							loading="lazy"
							src={url}
							width={80}
						/>
						{gone ? (
							<p className="text-center text-destructive text-xs">Removed</p>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}

function stateOf(version: EditVersion, first: boolean): string {
	if (version.current) {
		return "Shown now";
	}
	return first ? "Original" : "Edited";
}

function Version({
	before,
	version,
}: {
	/** The version it replaced; null for the first one. */
	before: EditVersion | null;
	version: EditVersion;
}) {
	const { editor } = version;
	const now = read(version);
	const old = before ? read(before) : null;
	return (
		<li className="border-border border-b py-3 last:border-b-0">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
				{editor ? (
					<>
						<AuthorAvatar author={{ ...editor, plus: false }} size="sm" />
						<span className="min-w-0 truncate font-semibold">
							{editor.name}
						</span>
					</>
				) : (
					<span className="font-semibold">Unknown player</span>
				)}
				{version.moderator ? (
					<Badge variant="secondary">Staff edit</Badge>
				) : null}
				{version.quick ? <Badge variant="outline">Quick fix</Badge> : null}
				<span className="ml-auto text-muted-foreground text-xs">
					{stateOf(version, before === null)} · <TimeAgo date={version.at} />
				</span>
			</div>
			{version.title === null ? null : (
				<p className="mt-2 break-words font-bold">
					<Changes after={version.title} before={before?.title ?? null} />
				</p>
			)}
			<p className="mt-2 whitespace-pre-wrap break-words text-sm">
				<Changes after={now.text} before={old?.text ?? null} />
			</p>
			<Pictures now={now.urls} old={old?.urls ?? []} />
		</li>
	);
}

function VersionList({ history }: { history: EditHistory }) {
	const { deleted, versions } = history;
	const newestFirst = versions
		.map((version, i) => ({ before: versions[i - 1] ?? null, version }))
		.reverse();
	return (
		<>
			{deleted ? (
				<p className="rounded-lg bg-tint p-3 text-sm">
					Deleted. Only staff can see this history.
				</p>
			) : null}
			{versions.length === 1 ? (
				<p className="text-muted-foreground text-sm">
					No earlier version was kept.
				</p>
			) : null}
			<ol>
				{newestFirst.map(({ before, version }) => (
					<Version
						before={before}
						key={`${version.at}-${version.current}`}
						version={version}
					/>
				))}
			</ol>
		</>
	);
}

export function EditHistoryDialog({
	id,
	onOpenChange,
	open,
	type,
}: {
	id: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	type: EditTarget;
}) {
	const history = useQuery({
		enabled: open,
		queryFn: () => api.get<EditHistory>(`/api/social/history/${type}/${id}`),
		queryKey: ["social", "edit-history", type, id],
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="max-h-[min(620px,80dvh)] content-start gap-3 sm:max-w-[560px]">
				<DialogHeader>
					<DialogTitle className="font-bold text-base">
						Edit history
					</DialogTitle>
					<DialogDescription>
						Every version of this {NOUN[type]}, newest first.
					</DialogDescription>
				</DialogHeader>
				<div className="min-h-40">
					<QueryView
						data={history.data}
						error={history.data ? null : history.error}
						errorTitle="Couldn't load the edit history"
						label="Loading the edit history"
						loading={history.isPending}
						onRetry={() => history.refetch()}
						sample={SAMPLE}
					>
						{(shown) => <VersionList history={shown} />}
					</QueryView>
				</div>
			</DialogContent>
		</Dialog>
	);
}
