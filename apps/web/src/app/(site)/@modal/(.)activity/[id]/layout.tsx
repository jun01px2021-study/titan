import type { ReactNode } from "react";
import { PostDialog } from "@/components/social/post-dialog";

/**
 * A post opened from inside the site (the feed's post links) in a dialog
 * over the page, at the post's own address (#175). The dialog lives here so
 * it stays open from the loading state to the post, without opening twice.
 */
export default async function PostModalLayout({
	children,
	params,
}: {
	children: ReactNode;
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return <PostDialog id={id}>{children}</PostDialog>;
}
