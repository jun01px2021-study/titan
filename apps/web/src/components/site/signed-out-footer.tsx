"use client";

import type { CSSProperties } from "react";

import { ModeToggle } from "@/components/mode-toggle";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { useT } from "@/i18n/provider";
import { HelpMenu } from "./account-links";
import { RailPlay } from "./rail-play";
import { TeamPicker } from "./team-picker";

/** The footer's labels fade in with the last rows of the menu. */
const LATE = { "--i": 6 } as CSSProperties;

/** The foot of the rail and the phone drawer for a visitor (app-sidebar.tsx). */
export function SignedOutFooter({ onNavigate }: { onNavigate?: () => void }) {
	const t = useT();
	// Signed out, the blue button is still Play: the server list is public.
	// Sign-in takes the avatar's place below it, an ink circle with the Steam
	// mark that opens into "Sign in with Steam", so both states keep the same
	// two buttons in the same two spots.
	return (
		<div className="flex flex-col gap-2">
			<RailPlay onNavigate={onNavigate} />
			<SteamSignInButton
				className="h-12 w-full justify-start gap-0 rounded-full bg-foreground p-0 font-bold text-[15px] text-background hover:bg-foreground/85 [&>svg]:mx-3.5 [&>svg]:size-5"
				label={t("Sign in with Steam")}
				labelClassName="rail-label"
				size="lg"
			/>
			<div className="flex items-center">
				<span className="grid size-12 shrink-0 place-items-center">
					<ModeToggle />
				</span>
				<span className="rail-label" style={LATE}>
					<TeamPicker />
				</span>
			</div>
			{/* No account menu yet: help, rules and legal open from here. */}
			<HelpMenu style={LATE} />
		</div>
	);
}
