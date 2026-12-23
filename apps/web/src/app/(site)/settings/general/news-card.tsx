"use client";

import {
	NEWS_LABEL,
	NEWS_PATH,
	NEWS_SECTIONS,
	type News,
	type NewsShown,
} from "@hype/contracts/whats-new";
import { Switch } from "@hype/ui/components/switch";

import { SettingRow, SettingsCard } from "@/components/core/setting-controls";
import { useNews } from "@/hooks/use-news";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { NEWS_KEY } from "@/lib/live/query-keys";

const VIEWS = [
	instantView<News, NewsShown, News>({
		queryKey: NEWS_KEY,
		saved: (_news, _change, next) => next,
		show: (news, { section, shown }) => {
			const others = news.off.filter((one) => one !== section);
			return { ...news, off: shown ? others : [...others, section] };
		},
	}),
];

/**
 * Settings → General → What's new (#1559): which parts of the site show the
 * number of new things on their row of the menu, on every device.
 */
export function NewsCard() {
	const news = useNews();
	const save = useInstantSave<NewsShown, News>({
		failed: ({ section }) => `${NEWS_LABEL[section].title} was not changed`,
		// The answer holds everything the change touched.
		refresh: () => undefined,
		save: (change) => api.put<News>(`${NEWS_PATH}/shown`, change),
		scope: NEWS_KEY,
		views: VIEWS,
	});
	if (!news) {
		return null;
	}
	return (
		<SettingsCard
			description="The menu shows how many things are new since you last looked, and a ! when something is ready to claim. Pick which parts count."
			id="whats-new"
			title="What's new"
		>
			{NEWS_SECTIONS.map((section) => {
				const { description, title } = NEWS_LABEL[section];
				return (
					<SettingRow
						description={description}
						id={`setting-new-${section}`}
						key={section}
						label={title}
					>
						<Switch
							aria-label={title}
							checked={!news.off.includes(section)}
							onCheckedChange={(next) => save.mutate({ section, shown: next })}
						/>
					</SettingRow>
				);
			})}
		</SettingsCard>
	);
}
