<script>
	import Self from './self-import-input.svelte';
	let { depth } = $props();
</script>

{#if depth > 0}
	<Self depth={depth - 1} />
{/if}
