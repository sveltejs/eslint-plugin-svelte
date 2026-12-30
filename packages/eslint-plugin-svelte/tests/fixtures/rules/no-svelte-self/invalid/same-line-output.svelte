<script>
	import { foo } from './foo.js';
	import SameLineInput from './same-line-input.svelte'; /* depth */ let { depth } = $props();
</script>

{#if depth > 0}
	<SameLineInput depth={foo(depth)} />
{/if}
