<script>
	const id = $props.id();
</script>

<form {id} method="post" rel="external"></form>
<button form={id} formaction="/upload">Upload</button>
<form id="{id}-other" method="post" rel="external"></form>
<button form="{id}-other" formaction="/upload">Upload</button>
