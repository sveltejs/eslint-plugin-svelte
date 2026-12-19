<script>
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
</script>

<Foo>
	<h1 slot="header">a</h1>
	default
	<p class="a" slot="item" let:item let:index={i} let:data={{ value }}>{item} {i} {value}</p>
	<Bar slot="bar">bar</Bar>
	<svelte:fragment slot="footer" let:item>
		<p>{item}</p>
		text
	</svelte:fragment>
</Foo>
<svelte:component this={Foo}>
	<input slot="input" />
</svelte:component>
