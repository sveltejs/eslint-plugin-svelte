<script>
	import { foo } from './foo.js'; /* depth */ let { depth } = $props();
</script>

{#if depth > 0}
	<svelte:self depth={foo(depth)} />
{/if}
