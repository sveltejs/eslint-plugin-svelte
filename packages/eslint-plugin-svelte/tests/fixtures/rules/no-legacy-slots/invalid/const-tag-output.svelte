<script>
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
</script>

<Foo>
	{#snippet header()}
		{@const title = 'Hello'}
		{title}
	{/snippet}
	{#snippet footer()}
	<Bar>
		{@const title = 'Hello'}
		{title}
	</Bar>
	{/snippet}
</Foo>
