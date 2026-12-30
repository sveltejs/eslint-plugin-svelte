<script>
	import Tree from './shadowed-import-input.svelte';
	let { items } = $props();
</script>

{#each items as Tree}
	<svelte:self items={Tree.items} />
{/each}
