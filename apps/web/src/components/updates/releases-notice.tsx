import { linkTargetProps } from "@hype/contracts/own-site";
import { RELEASES_URL } from "@hype/contracts/release-notes";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { ArchiveIcon } from "lucide-react";

/** Said on the patch notes archive and on every note in it (#1421). */
export function ReleasesNotice({ className }: { className?: string }) {
	return (
		<Alert className={className}>
			<ArchiveIcon aria-hidden />
			<AlertTitle>Titan 3 updates are on GitHub</AlertTitle>
			<AlertDescription>
				These patch notes are an archive.{" "}
				<a href={RELEASES_URL} {...linkTargetProps(RELEASES_URL)}>
					See what's new
				</a>
			</AlertDescription>
		</Alert>
	);
}
