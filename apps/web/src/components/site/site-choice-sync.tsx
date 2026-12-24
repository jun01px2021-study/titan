"use client";

import type { PlayerSettingsPatch } from "@hype/contracts/player-settings";
import type { SiteChoiceKey } from "@hype/contracts/site-choice-settings";
import { useCallback, useEffect, useRef } from "react";

import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { useMe } from "@/hooks/use-me";
import {
	readChoicesAccount,
	readSiteChoices,
	rememberChoicesAccount,
	SITE_CHOICES,
	settleChoices,
	writeSiteChoices,
} from "@/lib/site-choices";

/**
 * Sets one of the website choices: at once in this browser, and on the
 * account when signed in, so it follows the player to every device (#668).
 * A visitor's choice stays in the browser and goes up when they sign in.
 */
export function useSetSiteChoice() {
	const { data: me } = useMe();
	const { mutate } = useSavePlayerSettings();
	const signedIn = Boolean(me);
	return useCallback(
		(key: SiteChoiceKey, value: boolean) => {
			SITE_CHOICES[key].write(value);
			if (signedIn) {
				mutate({ [key]: value } as PlayerSettingsPatch);
			}
		},
		[mutate, signedIn]
	);
}

/**
 * Signed in only: keeps this browser's copy in step with the account, and
 * sends up what was chosen here before the account had the setting.
 */
export function SiteChoiceSync({ accountId }: { accountId: string }) {
	const { data } = usePlayerSettings();
	const { mutate } = useSavePlayerSettings();
	const settled = useRef(false);
	useEffect(() => {
		if (!data) {
			return;
		}
		const owner = readChoicesAccount();
		const { send, write } = settleChoices({
			account: data,
			first: !settled.current,
			local: readSiteChoices(),
			mine: owner === null || owner === accountId,
		});
		settled.current = true;
		if (owner !== accountId) {
			rememberChoicesAccount(accountId);
		}
		writeSiteChoices(write);
		if (Object.keys(send).length > 0) {
			mutate(send);
		}
	}, [accountId, data, mutate]);
	return null;
}
