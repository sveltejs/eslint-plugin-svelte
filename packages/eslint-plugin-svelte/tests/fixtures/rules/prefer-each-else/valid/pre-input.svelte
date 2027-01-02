<script>
	let items = [];
</script>

<!-- Whitespace that Svelte keeps next to the `{#each}` block inside `<pre>` elements -->
<pre>Items:{#if items.length}
	{#each items as item}{item};{/each}{:else}none{/if}</pre>

<pre><code>{#if !items.length}none{:else}{#each items as item}{item};{/each}
{/if}</code></pre>
