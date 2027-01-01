<script lang="ts">
	type Reply = { text: string; replies?: Reply[] };
	let { text, replies }: Reply = $props();
</script>

{text}
{#if replies?.length}
	<svelte:self {...replies.at(-1)} />
{/if}
