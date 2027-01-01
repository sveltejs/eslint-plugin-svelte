<script>
	// a detached comment

	// svelte-ignore export_let_unused

	export let context = null;
	export let depth;
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
