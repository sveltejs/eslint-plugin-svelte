<script>
	import A from './A.svelte';
	import * as ns from './ns.js';
	let { X, items, Y = A, children: Child } = $props();
	let State = $state.raw(A);
	const Derived = $derived(X ?? Y);
</script>

<svelte:component this={A} />
<svelte:component this={X} a="1" />
<svelte:component a="1" this={Y} b="2">text</svelte:component>
<svelte:component
	this={State}
	a="1"
/>
<svelte:component this="{Derived}"></svelte:component>
<svelte:component this={ns.Foo} />
<svelte:component this={Child}><svelte:component this={X}>text</svelte:component></svelte:component>
{#each items as item}
	<svelte:component this={item.component} {...item.props} />
{/each}
{#each items as { component: Item }}
	<svelte:component this={Item} />
	{@const Const = Item}
	<svelte:component this={Const} />
{/each}
