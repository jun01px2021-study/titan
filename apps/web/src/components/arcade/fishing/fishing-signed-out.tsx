/**
 * The Old Pond for a visitor who is not signed in: the pond, and what the game
 * is. A server component, so the scene is in the first HTML.
 */
import "./fishing.css";
import "./fishing-round.css";
import "./fishing-panel.css";

import {
	FISHING_CATCHES,
	type FishingCatchId,
	fishingCatch,
} from "@hype/contracts/fishing-catches";
import { PAGE_FLUSH } from "@/components/site/page-header";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { CatchArt, PondLand, PondShore } from "./fishing-art";
import { FISHING_PAGE } from "./fishing-page";
import { pondLight } from "./fishing-text";

const SHOWN: FishingCatchId[] = [
	"mackerel",
	"frog",
	"sandvich",
	"spycrab",
	"intel",
	"ingot",
];

export function FishingSignedOut({ callbackURL }: { callbackURL: string }) {
	const light = pondLight(Date.now());
	return (
		<div className={FISHING_PAGE} data-shell-wide="" {...PAGE_FLUSH}>
			<section aria-label="The Old Pond" className="op-scene md:rounded-2xl">
				<div className="op-grid">
					<div className="op-stage">
						<PondLand light={light} />
						<PondShore light={light} />
						<header className="op-top">
							<h1 className="font-display font-extrabold uppercase">
								The Old Pond
							</h1>
						</header>
					</div>
					<div className="op-panel op-gate">
						<p className="op-gate-title font-display font-extrabold uppercase">
							Something moves down there
						</p>
						<p>
							Cast a line, strike when the float goes under, and reel in one of{" "}
							{FISHING_CATCHES.length} things. What you land sells for credits
							and XP. It costs nothing.
						</p>
						<SteamSignInButton callbackURL={callbackURL} size="lg" />
						<ul className="op-gate-catches">
							{SHOWN.map((id) => (
								<li key={id}>
									<CatchArt of={id} />
									{fishingCatch(id).name}
								</li>
							))}
						</ul>
					</div>
				</div>
			</section>
		</div>
	);
}
