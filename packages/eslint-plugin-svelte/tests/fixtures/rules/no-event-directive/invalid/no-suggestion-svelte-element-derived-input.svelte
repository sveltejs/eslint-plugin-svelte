<script>
	import { onMount } from 'svelte';
	let actions = $state();
	let handler = $derived(actions.click);
	onMount(() => {
		actions = { click: () => console.log('ok') };
	});
</script>

<svelte:element this={'button'} on:click={handler}>Click</svelte:element>
