<script>
	import ConfiguredGlobalInput from './configured-global-input.svelte';
	let { depth } = $props();
</script>

{#if depth > 0}
	<ConfiguredGlobalInput depth={depth - 1} />
{/if}
