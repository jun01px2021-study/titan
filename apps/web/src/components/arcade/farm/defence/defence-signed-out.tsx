/** Farm defence for a visitor: the day's challenge, and the Steam sign-in. */
import "./defence.css";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { DefenceChallenge } from "./defence-challenge";

export function DefenceSignedOut({
	callbackURL,
	today,
}: {
	callbackURL: string;
	today: number;
}) {
	return (
		<section aria-label="Farm defence" className="fd max-sm:-mx-4">
			<DefenceChallenge day={today} waves={0}>
				<SteamSignInButton
					callbackURL={callbackURL}
					className="fd-button fd-button-main"
					label="Sign in with Steam to play"
					size="lg"
				/>
			</DefenceChallenge>
		</section>
	);
}
