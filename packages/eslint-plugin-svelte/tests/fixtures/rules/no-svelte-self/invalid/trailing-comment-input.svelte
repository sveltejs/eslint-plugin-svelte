<script>
	import { foo } from './foo.js'; // @ts-ignore
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<svelte:self depth={foo(depth)} />
{/if}
