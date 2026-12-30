<script>
	// a detached comment

	import SvelteIgnoreInput from './svelte-ignore-input.svelte';
	// svelte-ignore export_let_unused

	export let context = null;
	export let depth;
</script>

{#if depth > 0}
	<SvelteIgnoreInput depth={depth - 1} />
{/if}
