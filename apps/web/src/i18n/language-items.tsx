"use client";

import {
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import { LanguagesIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { rememberLanguage } from "./cookie";
import { useHasLanguages, useI18n, useT } from "./provider";

/**
 * The language in the menus of a signed-out visitor: this browser keeps it.
 * Signed in it is a setting of the account (Settings > General).
 */
function useBrowserLanguage() {
	const router = useRouter();
	const { languages, locale } = useI18n();
	return {
		choose: (code: string) => {
			rememberLanguage(code);
			// The same page again, with the strings of the new language.
			router.refresh();
		},
		languages,
		value: locale,
	};
}

interface SubmenuClasses {
	rowClassName: string;
	tileClassName: string;
}

/**
 * Desktop: the "Language" submenu of the Explore menu. Nothing while English
 * is the only language: there is no choice to make.
 */
export function LanguageSubmenu(classes: SubmenuClasses) {
	return useHasLanguages() ? <Submenu {...classes} /> : null;
}

function Submenu({ rowClassName, tileClassName }: SubmenuClasses) {
	const t = useT();
	const { choose, languages, value } = useBrowserLanguage();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className={rowClassName}>
				<span className={tileClassName}>
					<LanguagesIcon aria-hidden="true" />
				</span>
				{t("Language")}
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className="w-44 p-1.5" sideOffset={6}>
				<DropdownMenuRadioGroup
					onValueChange={(next) => choose(String(next))}
					value={value}
				>
					{languages.map(({ code, name }) => (
						<DropdownMenuRadioItem
							className="rounded-lg py-1.5"
							key={code}
							lang={code}
							value={code}
						>
							{name}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}

/** Phone: the languages as buttons beside the word "Language", or nothing. */
export function LanguageRow() {
	return useHasLanguages() ? <Row /> : null;
}

function Row() {
	const t = useT();
	const { choose, languages, value } = useBrowserLanguage();
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="shrink-0 font-medium text-sm">{t("Language")}</span>
			<div className="flex flex-wrap justify-end gap-1">
				{languages.map(({ code, name }) => (
					<button
						aria-pressed={value === code}
						className={cn(
							"h-9 rounded-full bg-background/70 px-3 text-muted-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-background/45",
							value === code &&
								"bg-foreground text-background dark:bg-foreground"
						)}
						key={code}
						lang={code}
						onClick={() => choose(code)}
						type="button"
					>
						{name}
					</button>
				))}
			</div>
		</div>
	);
}
