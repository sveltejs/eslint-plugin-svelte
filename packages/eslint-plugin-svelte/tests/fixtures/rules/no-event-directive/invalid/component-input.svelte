<script>
	import Foo from './Foo.svelte';
	const handler = () => {};
</script>

<Foo on:change={handler} />
<Foo on:change />
<svelte:component this={Foo} on:change={handler} />
<button on:click={handler}>a</button>
