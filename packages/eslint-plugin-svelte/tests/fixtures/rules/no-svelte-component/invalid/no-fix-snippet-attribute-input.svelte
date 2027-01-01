<script>
	let { X } = $props();
	let footer = $state();
</script>

<svelte:component this={X} header="a">
	{#snippet header()}b{/snippet}
</svelte:component>
<svelte:component this={X} bind:footer>
	{#snippet footer()}b{/snippet}
</svelte:component>
