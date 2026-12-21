import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@hype/ui/components/accordion";
import type { Route } from "next";
import Link from "next/link";

const FAQ = [
	{
		a: "No. Every live campaign starts on its own and counts while you play on our servers. Event campaigns start once you redeem their event code.",
		q: "Do I need to start a campaign?",
	},
	{
		a: "The servers and this website sync once every minute. It will therefore take up to 1 minute for your updated progress to be reflected here and vice-versa.",
		q: "My campaign isn't showing any new progress here!",
	},
	{
		a: "Check the step's rules first: some steps only count on certain maps, modes or classes, or once an earlier campaign is done. The servers and this website sync once every minute, and you can force a sync through the !campaign menu in-game. If a contract still does not count, please report it as a bug.",
		q: "A contract isn't tracking!",
		report: true,
	},
	{
		a: "An event code unlocks a limited-time event campaign hosted by moderators. You can receive an event code from joining an event hosted by our moderators. Join our Steam group to receive a notification when an event is happening.",
		q: "What is an event code, and where can I get one?",
	},
	{
		a: "No. Progress you made on a campaign stays with it.",
		q: "Does my existing progress reset?",
	},
];

export function ChallengesFaq() {
	return (
		<Accordion className="rounded-lg border">
			{FAQ.map((item) => (
				<AccordionItem key={item.q} value={item.q}>
					<AccordionTrigger className="px-4">{item.q}</AccordionTrigger>
					<AccordionContent className="space-y-2 px-4 text-muted-foreground">
						<p>{item.a}</p>
						{item.report ? (
							<Link className="underline" href={"/support" as Route}>
								Open the reporting tool
							</Link>
						) : null}
					</AccordionContent>
				</AccordionItem>
			))}
		</Accordion>
	);
}
