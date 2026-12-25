import { hasRole } from "@hype/auth/role-rank";
import type { Metadata } from "next";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import {
	UploadPluginButton,
	UploadsView,
} from "@/components/servers/admin/plugin-uploads/uploads-view";
import { AllServersButton } from "@/components/servers/admin/plugins/plugins-buttons";
import { SponsoredPluginsReview } from "@/components/servers/admin/sponsored-plugins/sponsored-plugins-review";

export const metadata: Metadata = {
	title: "Uploaded plugins · Plugins",
};

/**
 * Plugins admins uploaded, and those sponsors ask for. Mods see them; admins
 * upload, move, remove and decide.
 */
export default async function Page() {
	const me = await requireAdminRole("mod", "/admin/servers/plugins/uploads");
	const canAdmin = hasRole(me.user.role, "admin");
	return (
		<StaffPage
			actions={
				<>
					<AllServersButton />
					{canAdmin ? <UploadPluginButton /> : null}
				</>
			}
			description="Plugins added by hand: where each one runs, its versions, and whether it loaded."
			title="Uploaded plugins"
		>
			<SponsoredPluginsReview canEdit={canAdmin} />
			<UploadsView canAdmin={canAdmin} />
		</StaffPage>
	);
}
