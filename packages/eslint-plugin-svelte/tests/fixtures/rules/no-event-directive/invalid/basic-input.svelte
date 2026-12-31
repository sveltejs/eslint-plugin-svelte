<script>
	import Foo from './Foo.svelte';
	const handler = () => {};
</script>

<svelte:window on:keydown={handler} />
<button on:click={handler}>a</button>
<button on:click>b</button>
<button on:click|capture|preventDefault={handler} on:mouseenter={handler}>c</button>
<custom-element on:custom-event={handler}></custom-element>
<svelte:element this="div" on:click={handler} />
<Foo on:change={handler} />
<Foo on:change />
<svelte:component this={Foo} on:change={handler} />
