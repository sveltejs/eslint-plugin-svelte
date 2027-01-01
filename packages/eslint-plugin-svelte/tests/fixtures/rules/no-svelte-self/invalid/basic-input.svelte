<script>
	import { foo } from './foo.js';
	let { depth } = $props();
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} {foo} />
	<svelte:self depth={depth - 1}>text</svelte:self>
{/if}
