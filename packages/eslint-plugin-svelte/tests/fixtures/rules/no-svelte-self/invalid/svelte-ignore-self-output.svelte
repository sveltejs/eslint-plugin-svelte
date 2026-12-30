<script>
	let { depth } = $props();
</script>

{#if depth > 0}
	<!-- svelte-ignore svelte_self_deprecated -->
	<svelte:self depth={depth - 1} />
{/if}
