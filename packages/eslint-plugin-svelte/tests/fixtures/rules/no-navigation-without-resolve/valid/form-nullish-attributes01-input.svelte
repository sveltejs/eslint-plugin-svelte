<script>
	let { publish } = $props();
</script>

<dialog>
	<form method="dialog">
		<button formmethod={undefined} formaction="/unused">Close</button>
		<button form={null} formaction="/unused">Close</button>
		<button formmethod={publish ? 'dialog' : undefined} formaction="/unused">Close</button>
		<input type={undefined} formmethod="post" formaction="/unused" />
	</form>
	<form method="dialog" action="/save">
		<!-- The same condition: `post` is never sent to `/save`. -->
		<button formmethod={publish ? 'post' : undefined} formaction={publish ? '?/publish' : undefined}
			>Save</button
		>
	</form>
</dialog>
