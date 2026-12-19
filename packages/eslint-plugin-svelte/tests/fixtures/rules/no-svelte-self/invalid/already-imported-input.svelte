<script>
	import Tree from './already-imported-input.svelte';
	let { depth } = $props();
</script>

{#if depth > 0}
	<Tree depth={depth - 1} />
	<svelte:self depth={depth - 1} />
{/if}
