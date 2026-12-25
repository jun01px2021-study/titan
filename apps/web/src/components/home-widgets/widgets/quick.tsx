"use client";

import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import { WidgetCard } from "../widget-card";
import { QuickPet } from "./quick-pet";
import { QuickShortcuts } from "./quick-shortcuts";
import { QuickTodos } from "./quick-todo";

/**
 * Quick access (#2049): feed your pet, do what waits for you and open the
 * pages you use most, without leaving the home page. Each part draws nothing
 * when it has nothing to say.
 */
export function QuickWidget() {
	return (
		<WidgetCard title={HOME_WIDGET_TITLES.quick}>
			<div className="space-y-4">
				<QuickPet />
				<QuickTodos />
				<QuickShortcuts />
			</div>
		</WidgetCard>
	);
}
