// Send a picture to the We Are Titan wall from the pack's own page (#572). The
// form and the player's list are the site's, opened inside the launcher.
import {
	GALLERY_MY_SUBMISSIONS_HREF,
	GALLERY_SUBMIT_HREF,
} from "@hype/contracts/gallery-submissions";
import { ImagesIcon, ImageUpIcon } from "lucide-react";

import { useAccount } from "../lib/queries";
import { openSitePage } from "../lib/site-pages";
import { DownloadPanel } from "./download-frame";
import { DlButton } from "./download-item";

/** Signed out there is no list yet, and the form asks to sign in first. */
export function ScreenshotsPanel() {
	const signedOut = useAccount().data === null;
	return (
		<DownloadPanel title="Your screenshots">
			<p>
				Want yours on the wall? Staff look at each one first.
				{signedOut ? " You sign in with Steam before you send it." : null}
			</p>
			<div className="mt-3 flex flex-wrap gap-2">
				<DlButton
					icon={<ImageUpIcon />}
					label="Send a screenshot"
					look="brand"
					onClick={() => openSitePage(GALLERY_SUBMIT_HREF)}
				/>
				{signedOut ? null : (
					<DlButton
						icon={<ImagesIcon />}
						label="My submissions"
						onClick={() => openSitePage(GALLERY_MY_SUBMISSIONS_HREF)}
					/>
				)}
			</div>
		</DownloadPanel>
	);
}
