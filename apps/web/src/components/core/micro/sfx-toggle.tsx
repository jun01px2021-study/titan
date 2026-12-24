"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { Volume2Icon, VolumeXIcon } from "lucide-react";

import { useSetSiteChoice } from "@/components/site/site-choice-sync";
import { playSfx, useSfxMuted } from "@/lib/sfx";

/**
 * A small speaker button that turns the site's game sounds on and off.
 * The same switch as Sounds in Settings, Customization: on the account when
 * signed in, else in this browser.
 * Turning sound on plays a tiny tick so you hear that it worked.
 */
export function SfxToggle({ className }: { className?: string }) {
	const [muted] = useSfxMuted();
	const setChoice = useSetSiteChoice();
	const label = muted ? "Sound off" : "Sound on";
	return (
		<Button
			aria-label={label}
			aria-pressed={!muted}
			className={cn("text-muted-foreground hover:text-foreground", className)}
			onClick={() => {
				const next = !muted;
				setChoice("siteSounds", !next);
				if (!next) {
					playSfx("tick");
				}
			}}
			size="icon-sm"
			title={label}
			type="button"
			variant="ghost"
		>
			{muted ? (
				<VolumeXIcon aria-hidden="true" />
			) : (
				<Volume2Icon aria-hidden="true" />
			)}
		</Button>
	);
}
