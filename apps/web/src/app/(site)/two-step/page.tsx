import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";

import { SessionCheck } from "@/components/security/two-step/session-check";
import { StaffTwoStepBlocked } from "@/components/security/two-step/staff-notice";
import { PageContainer } from "@/components/site/page-header";
import { adminPathOf } from "@/lib/admin-path";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "Confirm it's you" };

/**
 * Where the staff console sends a staff member whose session has not passed
 * the second step yet (#484): the check, or the way to set one up.
 */
export default async function TwoStepPage({
	searchParams,
}: {
	searchParams: Promise<{ next?: string | string[] }>;
}) {
	const next = adminPathOf((await searchParams).next);
	const me = await getMe();
	if (!me) {
		redirect(`/login?callbackURL=${encodeURIComponent(next)}`);
	}
	if (me.twoStep?.state === "setup") {
		return (
			<PageContainer>
				<StaffTwoStepBlocked />
			</PageContainer>
		);
	}
	if (me.twoStep?.state !== "confirm") {
		redirect((me.twoStep ? next : "/") as Route);
	}
	return (
		<PageContainer>
			<SessionCheck next={next} />
		</PageContainer>
	);
}
