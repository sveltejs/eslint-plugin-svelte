<script>
	import Foo from './Foo.svelte';
	const outer = 'a';
</script>

<Foo>
	<div slot="header">
		{@const title = 'Hello'}
		{title}
	</div>
	<svelte:element this={'div'} slot="footer">
		{@const title = 'Hello'}
		{title}
	</svelte:element>
</Foo>
<Foo>
	{@const title = 'hi'}
	<p>{title}</p>
	<p slot="title">a</p>
</Foo>
<Foo>
	{@const outer = 'b'}
	<p>{outer}</p>
	<p slot="header">{outer}</p>
</Foo>
