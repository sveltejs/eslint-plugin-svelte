<script>
	const id = $props.id();
	let { other } = $props();
</script>

<dialog>
	<form {id} method="dialog" action="/save"></form>
	<button form={id} formmethod="post">Save</button>
</dialog>
<form id="{id}-{other}" method="post" rel="external"></form>
<button form="{id}-{other}" formaction="/upload">Upload</button>
<button form={other} formaction="/upload">Upload</button>
