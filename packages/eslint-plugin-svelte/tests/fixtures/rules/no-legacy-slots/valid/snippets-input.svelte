<script>
	import Foo from './Foo.svelte';
	let { children } = $props();
</script>

<Foo>
	{#snippet header({ item })}
		<p>{item}</p>
	{/snippet}
	{@render children?.()}
</Foo>
<my-element><div slot="header">native slot</div></my-element>
