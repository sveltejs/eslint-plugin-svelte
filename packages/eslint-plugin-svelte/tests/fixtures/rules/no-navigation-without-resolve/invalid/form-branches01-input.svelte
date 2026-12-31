<script>
	let { editing, step } = $props();
</script>

<dialog>
	{#if editing}
		<form id="record" method="dialog" action="/update"></form>
	{:else if step}
		<form id="record" method="dialog" action="/next"></form>
	{:else}
		<form id="record" method="dialog" action="/create"></form>
	{/if}
	<button form="record" formmethod="post">Save</button>
</dialog>
{#if editing}
	<form id="mixed" method="post" rel="external"></form>
{/if}
{#if !editing}
	<form id="mixed" method="post"></form>
{/if}
<button form="mixed" formaction="/upload">Upload</button>
