"use client";

import {
	FREE_MENTION_SOUNDS,
	type FreeMentionSound,
	MENTION_SOUND_ITEM_TYPE,
} from "@hype/contracts/mention-sounds";
import { Button } from "@hype/ui/components/button";

import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { ItemSoundChip } from "@/components/items/preview/item-sound";

/**
 * The free mention sounds of the Mention Sound slot (#2013), each with a play
 * button. The choice is a setting, not an item: it plays while the slot is
 * empty. One that staff switched off is left out.
 */
export function MentionSoundChoices({
	inUse,
	onPick,
}: {
	/** The slot is empty, so the chosen free sound is what plays. */
	inUse: boolean;
	onPick: () => void;
}) {
	const { data } = usePlayerSettings();
	const save = useSavePlayerSettings();
	const locked = data?.lockedOptions.mentionSound ?? [];
	return (
		<fieldset className="flex flex-col gap-1.5">
			<legend className="mb-1.5 font-medium text-sm">Free sounds</legend>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{FREE_MENTION_SOUNDS.map((sound: FreeMentionSound, choice) =>
					locked.includes(choice) ? null : (
						<div className="relative" key={sound.slug}>
							<Button
								aria-pressed={inUse && data?.values.mentionSound === choice}
								className="h-10 w-full justify-start pr-11 aria-pressed:border-primary aria-pressed:bg-primary/10"
								disabled={!data}
								onClick={() => {
									save.mutate({ mentionSound: choice });
									onPick();
								}}
								variant="outline"
							>
								<span className="truncate">{sound.name}</span>
							</Button>
							<ItemSoundChip
								className="absolute inset-y-0 right-1 my-auto"
								item={{ function: sound.slug, type: MENTION_SOUND_ITEM_TYPE }}
								name={sound.name}
							/>
						</div>
					)
				)}
			</div>
			<p className="text-muted-foreground text-xs">
				You hear it when somebody mentions you. A Mention Sound item in this
				slot plays instead.
			</p>
		</fieldset>
	);
}
