"use client";

import { useT } from "@/i18n/provider";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import { WidgetCard } from "../widget-card";
import { QuickPet } from "./quick-pet";
import { QuickShortcuts } from "./quick-shortcuts";
import { QuickTodos } from "./quick-todo";

/**
 * Quick access (#2049): feed your pet, do what waits for you and open the
 * pages you use most, without leaving the home page. Each part draws nothing
 * when it has nothing to say. No text can be selected: a button can go away
 * under a double click, and the second click would mark the words below it.
 */
export function QuickWidget() {
	const t = useT();
	return (
		<WidgetCard title={t(HOME_WIDGET_TITLES.quick)}>
			<div className="select-none space-y-4">
				<QuickPet />
				<QuickTodos />
				<QuickShortcuts />
			</div>
		</WidgetCard>
	);
}
