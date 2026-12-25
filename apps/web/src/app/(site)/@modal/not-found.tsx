/** What the dialog says when a link in a list leads to something deleted. */
export default function ModalNotFound() {
	return (
		<div className="grid gap-1 py-10 text-center">
			<p className="font-semibold text-lg">Not found</p>
			<p className="text-muted-foreground">
				This probably used to exist, but it does not now.
			</p>
		</div>
	);
}
