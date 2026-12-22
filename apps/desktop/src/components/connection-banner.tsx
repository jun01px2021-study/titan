import { Alert } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import { LoaderCircleIcon, RefreshCwIcon, WifiOffIcon } from "lucide-react";
import { useState } from "react";

import {
	checkConnection,
	connectionText,
	useConnection,
	useNetwork,
} from "../lib/connection";
import { useTimeZone } from "../lib/time";

/**
 * Over every page while titan.tf can't be reached (#1380): what is wrong and
 * how old the saved lists below it are. It goes by itself once titan.tf
 * answers again; Retry only asks sooner.
 */
export function ConnectionBanner() {
	const connection = useConnection();
	const network = useNetwork();
	const zone = useTimeZone();
	const [checking, setChecking] = useState(false);
	const text = connectionText(connection, network, zone);
	if (!text) {
		return null;
	}
	const retry = async () => {
		setChecking(true);
		await checkConnection();
		setChecking(false);
	};
	return (
		<div className="ln-notice shrink-0 px-8" data-slot="connection-banner">
			<Alert role="status">
				<div className="flex min-w-0 items-center gap-3">
					<WifiOffIcon aria-hidden className="size-4 shrink-0" />
					<p className="min-w-0 flex-1 text-foreground">{text}</p>
					<Button
						className="shrink-0 rounded-full"
						disabled={checking}
						onClick={retry}
						size="sm"
						variant="outline"
					>
						{checking ? (
							<LoaderCircleIcon
								className="animate-spin motion-reduce:animate-none"
								data-icon="inline-start"
							/>
						) : (
							<RefreshCwIcon data-icon="inline-start" />
						)}
						Retry
					</Button>
				</div>
			</Alert>
		</div>
	);
}
