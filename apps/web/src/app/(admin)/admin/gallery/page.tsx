import type { Metadata } from "next";

import { ScreenshotQueue } from "@/components/admin/gallery/screenshot-queue";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminAccess } from "@/components/admin/require-role";

export const metadata: Metadata = { title: "Screenshots" };

/**
 * Screenshots players sent in for the We Are Titan wall. While the
 * server has no storage for them the page says so: players use Discord then.
 */
export default async function ScreenshotsPage() {
	await requireAdminAccess("gallery", "/admin/gallery");
	return (
		<StaffPage
			description="Accepted pictures show on the We Are Titan wall. The player is told either way."
			title="Screenshots"
		>
			<ScreenshotQueue />
		</StaffPage>
	);
}
