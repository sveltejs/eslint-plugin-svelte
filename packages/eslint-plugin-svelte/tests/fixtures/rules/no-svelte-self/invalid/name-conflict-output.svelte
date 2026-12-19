<script>
	import { NameConflictInput } from './foo.js';
	let { depth } = $props();
</script>

<NameConflictInput />
{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
