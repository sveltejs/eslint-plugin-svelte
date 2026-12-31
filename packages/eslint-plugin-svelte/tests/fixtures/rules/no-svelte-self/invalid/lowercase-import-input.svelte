<script>
	import self from './lowercase-import-input.svelte';
	let { depth } = $props();
	console.log(self);
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
