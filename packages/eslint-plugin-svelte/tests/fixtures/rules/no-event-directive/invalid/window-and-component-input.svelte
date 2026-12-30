<script>
	import Foo from './Foo.svelte';
	const fn = () => {};
</script>

<svelte:window on:keydown={fn} />
<Foo on:click={fn} />
<button on:click|once={fn}>a</button>
