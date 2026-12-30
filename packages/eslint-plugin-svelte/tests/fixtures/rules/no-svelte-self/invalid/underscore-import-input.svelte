<script>
	import _Self from './underscore-import-input.svelte';
	let { depth } = $props();
	console.log(_Self);
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
