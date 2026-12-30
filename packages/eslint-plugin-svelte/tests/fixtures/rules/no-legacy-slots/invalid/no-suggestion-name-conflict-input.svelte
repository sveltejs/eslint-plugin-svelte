<script>
	import { writable } from 'svelte/store';
	import Foo from './Foo.svelte';
	import Bar from './Bar.svelte';
	const header = writable('hi');
	const action = () => {};
</script>

<Foo><p slot="header">{$header}</p></Foo>
<Foo let:footer><p slot="footer">a</p></Foo>
<Foo let:data={{ footer }}><p slot="footer">a</p></Foo>
<Foo let:header><p slot="footer">{header}</p></Foo>
<Foo><p slot="Foo">a</p></Foo>
<Foo><Bar slot="Bar">a</Bar></Foo>
<Foo><p slot="action" use:action>a</p></Foo>
