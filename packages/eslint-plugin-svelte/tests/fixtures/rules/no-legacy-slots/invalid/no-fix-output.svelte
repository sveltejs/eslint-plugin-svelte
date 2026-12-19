<script>
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
	let title = 'a';
</script>

<Foo><p slot="title">{title}</p></Foo>
<Foo header="a"><p slot="header">a</p></Foo>
<Foo><p slot="foo-bar">a</p></Foo>
<Foo><p slot="default" let:item>{item}</p></Foo>
<Foo><p slot="children">a</p></Foo>
<Foo><p slot="if">a</p></Foo>
<Foo><Bar slot="bar" let:item>{item}</Bar></Foo>
<Foo let:item>{item}</Foo>
<Foo><svelte:fragment>a</svelte:fragment></Foo>
