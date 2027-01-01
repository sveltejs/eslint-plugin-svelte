<script>
	import Foo from './Foo.svelte';
</script>

<Foo>
	<p slot="header"class="a">a</p>
	<p class="a"slot="footer"id="b">b</p>
</Foo>
