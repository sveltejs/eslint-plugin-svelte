<script>
	import Foo from './Foo.svelte';
	const a = () => console.log('first');
	const b = () => console.log('second');
</script>

<button on:click={a} on:click={b}>Test</button>
<button on:click on:click={b}>Test</button>
<button on:click|capture={a} on:click|capture|once={b}>Test</button>
<button on:click|passive={a} on:click|passive={b}>Test</button>
<Foo on:click={a} on:click={b} />
