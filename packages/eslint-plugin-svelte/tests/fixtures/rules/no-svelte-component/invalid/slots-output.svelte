<script>
	import Parent from './Parent.svelte';
	import Child from './Child.svelte';

	let { Widget, widgets } = $props();
</script>

<Parent let:Panel>
	<Panel />
	<Widget slot="header" />
	<Child>
		<Panel slot="header" />
	</Child>
</Parent>

<Parent>
	<svelte:fragment slot="header" let:Panel>
		<Panel />
	</svelte:fragment>
</Parent>

{#each widgets as Item}
	<Parent>
		<Item slot="header" />
	</Parent>
{/each}
