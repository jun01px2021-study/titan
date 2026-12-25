"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { OptionSelect } from "@/components/core/setting-controls";
import { useSaveSettings } from "@/components/core/use-settings";
import { rememberLanguage } from "@/i18n/cookie";
import { useI18n, useT } from "@/i18n/provider";

/** The choice that follows the browser: nothing is saved. */
const AUTO = "auto";

/**
 * The language of the account (#223), on every device it signs in on. This
 * browser keeps it too, for the pages it opens signed out.
 */
export function LanguageSelect({ saved }: { saved: string }) {
	const t = useT();
	const router = useRouter();
	const { chosen, languages } = useI18n();
	const save = useSaveSettings("general");
	// What was just picked shows while it is being saved.
	const [picked, setPicked] = useState<string | null>(null);
	return (
		<OptionSelect
			aria-label={t("Language")}
			className="min-w-56"
			disabled={save.isPending}
			onChange={(value) => {
				const next = String(value);
				const language = next === AUTO ? "" : next;
				setPicked(next);
				save.mutate(
					{ language },
					{
						onError: () => setPicked(null),
						onSuccess: () => {
							rememberLanguage(language);
							// The same page again, with the strings of the new language.
							router.refresh();
						},
					}
				);
			}}
			options={[
				{ label: t("Auto (your browser's language)"), value: AUTO },
				...languages.map(({ code, name }) => ({ label: name, value: code })),
			]}
			value={picked ?? (saved || chosen || AUTO)}
		/>
	);
}
