<script>
	import * as _ns from './ns.js';
	let { _item, items } = $props();
</script>

<svelte:component this={_item.Comp} />
<svelte:component this={_ns.Comp} />
{#each items as _each}
	<svelte:component this={_each.Comp} />
{/each}
