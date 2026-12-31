<script>
	import Parent from './Parent.svelte';
	import Child from './Child.svelte';

	let { Widget, widgets } = $props();
</script>

<Parent let:Panel>
	<svelte:component this={Panel} />
	<svelte:component this={Widget} slot="header" />
	<Child>
		<svelte:component this={Panel} slot="header" />
	</Child>
</Parent>

<Parent>
	<svelte:fragment slot="header" let:Panel>
		<svelte:component this={Panel} />
	</svelte:fragment>
</Parent>

{#each widgets as Item}
	<Parent>
		<svelte:component this={Item} slot="header" />
	</Parent>
{/each}
