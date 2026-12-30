<script>
	let { publish } = $props();
</script>

<dialog>
	<form method="dialog" action="/save">
		<button formmethod="post" formaction={publish ? '?/publish' : undefined}>Save</button>
	</form>
	<form method={undefined} action="/get"></form>
	<form method="dialog" id="other">
		<button formmethod={publish ? 'post' : undefined} formaction="/publish">Publish</button>
		<button form={undefined} formmethod="post" formaction="/post">Post</button>
	</form>
	<form>
		<button type={undefined} formaction="/default-type">Go</button>
	</form>
</dialog>
