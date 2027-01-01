<script lang="ts">
	import { onMount } from 'svelte'; // @ts-expect-error temporary legacy default
	export let depth: number = '1';
	onMount(() => console.log(depth));
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
