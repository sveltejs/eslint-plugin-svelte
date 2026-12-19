<script>
	import A from './A.svelte';
	import * as ns from './ns.js';
	let { X, items, Y = A, children: Child } = $props();
	let State = $state.raw(A);
	const Derived = $derived(X ?? Y);
</script>

<A />
<X a="1" />
<Y a="1" b="2">text</Y>
<State
	a="1"
/>
<Derived></Derived>
<ns.Foo />
<Child><svelte:component this={X}>text</svelte:component></Child>
{#each items as item}
	<item.component {...item.props} />
{/each}
{#each items as { component: Item }}
	<Item />
	{@const Const = Item}
	<Const />
{/each}
