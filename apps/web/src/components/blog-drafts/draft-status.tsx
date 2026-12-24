import type { BlogDraftStatus } from "@hype/contracts/blog-drafts";

import { StatusPill, type Tone } from "@/components/admin/kit/status-pill";

const STATUS: Record<BlogDraftStatus, { label: string; tone: Tone }> = {
	draft: { label: "Draft", tone: "neutral" },
	published: { label: "Published", tone: "good" },
	rejected: { label: "Not published", tone: "bad" },
	review: { label: "Waiting for staff", tone: "wait" },
};

/** Where a writer's post is, in words. */
export function DraftStatus({ status }: { status: BlogDraftStatus }) {
	const { label, tone } = STATUS[status];
	return <StatusPill tone={tone}>{label}</StatusPill>;
}
