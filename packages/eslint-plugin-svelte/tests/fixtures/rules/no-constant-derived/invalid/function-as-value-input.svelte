<script lang="ts">
	let count = $state(1);
	let rendered = $derived(() => count * 2);
	let html = $derived(() => `<b>${count}</b>`);
	let converted = $derived(() => count * 3);
	let asserted = $derived(() => count as number | undefined);
	let visible = $derived(() => count > 1);
	let items = $derived(() => [count]);

	const label = $derived(`${converted}, ${-converted}, ${converted + 1}`);
	const next = $derived(asserted! + 1);
</script>

{rendered}{@html html}{label}{next}
{#if visible}{#each items as item}{item}{/each}{/if}
{#key rendered}{!visible}{/key}
