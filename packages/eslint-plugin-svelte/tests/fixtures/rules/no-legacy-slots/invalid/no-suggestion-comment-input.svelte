<script>
	import Foo from './Foo.svelte';
</script>

<Foo><p slot="header" let:item={/* comment */ i}>{i}</p></Foo>
