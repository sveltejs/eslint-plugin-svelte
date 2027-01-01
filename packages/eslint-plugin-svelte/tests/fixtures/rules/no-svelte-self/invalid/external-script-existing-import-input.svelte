<script module>
	import Self from './external-script-existing-import-input.svelte';
</script>

<script src="./tree.js"></script>

{#if $$props.depth > 0}
	<svelte:self depth={$$props.depth - 1} />
{/if}
