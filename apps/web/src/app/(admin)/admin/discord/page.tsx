import type { DiscordChannelOption } from "@hype/contracts/admin";
import type { Metadata } from "next";
import { DiscordForm } from "@/components/admin/discord-form";
import { requireAdminRole } from "@/components/admin/require-role";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Discord" };

/** Legacy discord.php / external/admin/discord.php. */
export default async function AdminDiscordPage() {
	await requireAdminRole("mod", "/admin/discord");
	const { channels, defaultColor } = await apiGetForPage<{
		channels: DiscordChannelOption[];
		defaultColor: string;
	}>("/api/admin/discord/channels");
	return (
		<PageContainer className="max-w-6xl">
			<PageHeader
				description="Post a message or announcement on the Discord server."
				title="Discord announcement"
			/>
			<AdminSettingsSearch>
				<DiscordForm channels={channels} defaultColor={defaultColor} />
			</AdminSettingsSearch>
		</PageContainer>
	);
}
