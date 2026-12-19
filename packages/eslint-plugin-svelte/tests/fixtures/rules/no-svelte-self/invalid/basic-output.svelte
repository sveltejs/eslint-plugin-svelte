<script>
	import { foo } from './foo.js';
	import BasicInput from './basic-input.svelte';
	let { depth } = $props();
</script>

{#if depth > 0}
	<BasicInput depth={depth - 1} {foo} />
	<svelte:self depth={depth - 1}>text</svelte:self>
{/if}
