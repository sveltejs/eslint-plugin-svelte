<script>
	export let depth;
</script>

<slot value={depth} />
<slot name="item" value={depth} />
{#if depth > 0}
	<svelte:self depth={depth - 1} let:value>
		<slot {value} />
	</svelte:self>
	<svelte:self depth={depth - 1}>
		<div slot="item" let:value><slot name="item" {value} /></div>
	</svelte:self>
{/if}
