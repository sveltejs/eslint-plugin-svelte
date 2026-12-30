<script>
	import { onMount } from 'svelte';
	let actions;
	onMount(() => {
		actions = { click: () => console.log('yes') };
	});
</script>

<svelte:element this={'button'} on:click={actions.click}>go</svelte:element>
