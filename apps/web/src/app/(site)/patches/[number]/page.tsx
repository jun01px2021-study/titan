import type { UpdatePatch } from "@hype/contracts/updates";
import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { apiGetPublicForPage } from "@/lib/api";

interface Props {
	params: Promise<{ number: string }>;
}

export const metadata: Metadata = { title: "Update" };

/** The patch number in the URL; null for a broken escape (`%E0`). */
function numberOf(segment: string): string | null {
	try {
		return decodeURIComponent(segment);
	} catch {
		return null;
	}
}

/** Old address of a patch note: it is an update now (#1962). */
export default async function PatchPage({ params }: Props) {
	const number = numberOf((await params).number);
	if (!number) {
		notFound();
	}
	const { href } = await apiGetPublicForPage<UpdatePatch>(
		`/api/updates/patch/${encodeURIComponent(number)}`
	);
	permanentRedirect(href as Route);
}
