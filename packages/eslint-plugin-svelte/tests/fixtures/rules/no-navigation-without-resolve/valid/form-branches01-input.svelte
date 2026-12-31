<script>
	let { editing } = $props();
</script>

{#if editing}
	<form id="record" method="post"></form>
{:else}
	<form id="record" method="post" rel="external"></form>
	<button form="record" formaction="/upload">Upload</button>
{/if}
<form id="first" method="post" rel="external"></form>
<form id="first" method="post"></form>
<button form="first" formaction="/upload">Upload</button>
