<script>
	import Foo from './Foo.svelte';
	let { onclick } = $props();
</script>

<svelte:window onkeydown={() => {}} />
<button {onclick}>a</button>
<button onclick={() => {}}>b</button>
<Foo onchange={() => {}} />
