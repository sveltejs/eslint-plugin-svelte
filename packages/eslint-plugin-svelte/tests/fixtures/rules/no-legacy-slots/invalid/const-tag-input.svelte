<script>
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
</script>

<Foo>
	<svelte:fragment slot="header">
		{@const title = 'Hello'}
		{title}
	</svelte:fragment>
	<Bar slot="footer">
		{@const title = 'Hello'}
		{title}
	</Bar>
</Foo>
