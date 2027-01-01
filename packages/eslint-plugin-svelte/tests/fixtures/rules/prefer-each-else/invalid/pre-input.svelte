<script>
	let items = [];
</script>

<!-- Nothing next to the `{#each}` block inside `<pre>` elements -->
<pre>Items:{#if items.length}{#each items as item}{item};{/each}{:else}
	none
{/if}</pre>

<pre><code>{#if !items.length} none {:else}{#each items as item}{item};{/each}{/if}</code></pre>

<!-- Not inside a `<pre>` element -->
<pre>Items:</pre>
{#if items.length}
	{#each items as item}
		<p>{item}</p>
	{/each}
{:else}
	<p>No items</p>
{/if}
