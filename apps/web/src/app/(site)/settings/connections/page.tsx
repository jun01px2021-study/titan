import type { Metadata } from "next";

import { ConnectedApps } from "./connected-apps";
import { ConnectionsSettings } from "./connections-settings";
import { YourApps } from "./your-apps";

export const metadata: Metadata = { title: "Connections" };

export default function ConnectionsSettingsPage() {
	return (
		<>
			<ConnectionsSettings />
			<ConnectedApps />
			<YourApps />
		</>
	);
}
