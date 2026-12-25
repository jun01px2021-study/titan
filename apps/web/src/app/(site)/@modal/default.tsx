/**
 * The site's dialog slot (see layout.tsx) is empty unless a link inside the
 * site opens a page over the one you are on, as an intercepting route next
 * to this file: (.)login is sign-in in a dialog (#462), (.)activity/[id] a
 * post from the feed (#175), and every page of the route dialog has its twin
 * here (components/site/route-dialog/routes.ts, #2015). A direct visit or a
 * refresh gets the full page.
 */
export default function NoModal() {
	return null;
}
