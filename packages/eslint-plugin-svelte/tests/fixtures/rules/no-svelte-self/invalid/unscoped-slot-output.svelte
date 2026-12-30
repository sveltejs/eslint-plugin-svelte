<script>
	import UnscopedSlotInput from './unscoped-slot-input.svelte';
	export let depth;
</script>

<slot value={depth} />
{#if depth > 0}
	<UnscopedSlotInput depth={depth - 1}><slot value={0} /></UnscopedSlotInput>
	<svelte:self depth={depth - 1} let:value>{value}</svelte:self>
{/if}
