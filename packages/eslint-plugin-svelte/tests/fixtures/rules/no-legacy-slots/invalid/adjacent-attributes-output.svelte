<script>
	import Foo from './Foo.svelte';
</script>

<Foo>
	{#snippet header()}
	<p class="a">a</p>
	{/snippet}
	{#snippet footer()}
	<p class="a" id="b">b</p>
	{/snippet}
</Foo>
