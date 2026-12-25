import { safeReturnPath } from "@hype/contracts/return-page";
import type { Metadata } from "next";

import {
	ReturnHereSignIn,
	SignInDialog,
	SignInDialogTitle,
} from "@/components/site/sign-in-dialog";
import {
	SignInPanel,
	type SignInParams,
} from "@/components/site/sign-in-panel";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "Sign in" };

/**
 * /login opened from a link inside the site: the sign-in panel in a dialog
 * over the page you were on (#462). A direct visit or a refresh gets the
 * full page (app/login). Without a `callbackURL`, signing in comes back to
 * the page under the dialog.
 */
export default async function SignInModal({
	searchParams,
}: {
	searchParams: Promise<SignInParams>;
}) {
	const params = await searchParams;
	return (
		<SignInDialog>
			<SignInPanel
				params={params}
				signIn={
					safeReturnPath(params.callbackURL) ? null : <ReturnHereSignIn />
				}
				title={<SignInDialogTitle />}
			/>
		</SignInDialog>
	);
}
