import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import {
	SettingsDescription,
	SettingsNav,
	SettingsSubNav,
} from "@/components/core/settings-nav";
import { SettingsSearch } from "@/components/core/settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { MoreMessages } from "@/i18n/provider";
import { getT, messagesFor } from "@/i18n/server";
import { getMe } from "@/lib/session";
import { settingsReturnPath } from "@/lib/settings-return";

export default async function SettingsLayout({
	children,
}: {
	children: ReactNode;
}) {
	const me = await getMe();
	if (!me) {
		// Back to the settings page that was asked for (set by proxy.ts), e.g.
		// Connections from the Discord bot's "Link my accounts" button.
		const back = settingsReturnPath((await headers()).get("x-request-path"));
		redirect(`/login?callbackURL=${encodeURIComponent(back)}`);
	}
	const [t, settings, options] = await Promise.all([
		getT(),
		messagesFor("settings"),
		messagesFor("options"),
	]);
	return (
		<PageContainer>
			<MoreMessages messages={{ ...settings, ...options }}>
				<SettingsSubNav />
				<PageHeader
					description={<SettingsDescription />}
					title={t("Settings")}
				/>
				<div className="grid grid-cols-1 gap-6 md:grid-cols-[180px_minmax(0,1fr)]">
					<aside className="hidden min-w-0 md:sticky md:top-16 md:block md:self-start">
						<SettingsNav />
					</aside>
					<div className="min-w-0 space-y-4">
						<SettingsSearch>{children}</SettingsSearch>
					</div>
				</div>
			</MoreMessages>
		</PageContainer>
	);
}
