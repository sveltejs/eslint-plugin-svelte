<script>
	import Tree from './shadowed-import-input.svelte';
	import ShadowedImportInput from './shadowed-import-input.svelte';
	let { items } = $props();
</script>

{#each items as Tree}
	<ShadowedImportInput items={Tree.items} />
{/each}
