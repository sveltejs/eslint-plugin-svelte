<script>
	let { method, ...rest } = $props();
</script>

<dialog>
	<form method="dialog" action="/save">
		<button>Cancel</button>
		<button formmethod="dialog">Close</button>
		<button type="button" formmethod="post">Open</button>
		<button formmethod="post" formaction="?/save">Save</button>
		<button formmethod={method}>Unknown</button>
		<button formmethod={undefined}>None</button>
		<button formmethod="post" {...rest}>Spread</button>
		<input formmethod="post" />
		<button form="missing" formmethod="post">Other</button>
	</form>
</dialog>
