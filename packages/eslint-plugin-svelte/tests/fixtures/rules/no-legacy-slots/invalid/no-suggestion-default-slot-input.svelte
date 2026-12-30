<script>
	import Foo from './Foo.svelte';
</script>

<Foo>
	<p slot="header">a</p>
	<p slot="default">b</p>
</Foo>
<Foo>
	<p slot="header">a</p>
	<svelte:fragment slot="default">b</svelte:fragment>
</Foo>
