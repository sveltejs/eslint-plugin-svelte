<svelte:options customElement="my-card" />

<script>
	import Foo from './Foo.svelte';
</script>

{#if $$slots.title}
	<slot name="title" />
{/if}
<Foo><p slot="header">a</p></Foo>
