<script>
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
</script>

<Foo>
	{#snippet header()}
	<h1>a</h1>
	{/snippet}
	default
	{#snippet item({ item, index: i, data: { value } })}
	<p class="a">{item} {i} {value}</p>
	{/snippet}
	{#snippet bar()}
	<Bar>bar</Bar>
	{/snippet}
	{#snippet footer({ item })}
		<p>{item}</p>
		text
	{/snippet}
</Foo>
<svelte:component this={Foo}>
	{#snippet input()}
	<input />
	{/snippet}
</svelte:component>
