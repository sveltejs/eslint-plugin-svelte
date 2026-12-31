<script>
	import { foo } from './foo.js'; /* the helper */ // for the depth
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<svelte:self depth={foo(depth)} />
{/if}
