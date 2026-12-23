import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SecuritySettings } from "@/components/security/two-step/security-settings";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Security" };

/** Two-step sign-in is for staff accounts (#484). */
export default async function SecuritySettingsPage() {
	const me = await getMe();
	if (!me?.twoStep) {
		redirect("/settings/general");
	}
	return <SecuritySettings accountName={me.user.name} />;
}
