<script>
	import Foo from './Foo.svelte';
</script>

<Foo><p slot="arguments">a</p></Foo>
<Foo><p slot="eval">a</p></Foo>
<Foo><p slot="await">a</p></Foo>
<Foo><p slot="$header">a</p></Foo>
<Foo><p slot="header" let:$item>a</p></Foo>
