<script lang="ts">
	import { onMount } from 'svelte';
	import TrailingDirectiveInput from './trailing-directive-input.svelte'; // @ts-expect-error temporary legacy default
	export let depth: number = '1';
	onMount(() => console.log(depth));
</script>

{#if depth > 0}
	<TrailingDirectiveInput depth={depth - 1} />
{/if}
