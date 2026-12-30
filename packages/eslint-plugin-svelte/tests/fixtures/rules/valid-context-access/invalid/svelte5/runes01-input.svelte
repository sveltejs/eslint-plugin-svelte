<script>
	import { setContext } from 'svelte';

	let { value } = $props();
	const a = $derived(setContext('a', value)); // error
	const b = $derived.by(() => setContext('b', value)); // error
	$effect(() => {
		setContext('c', value); // error
	});
	$effect.pre(() => {
		setContext('d', value); // error
	});
	const attachment = () => {
		setContext('e', value); // error
	};
</script>

<p {@attach attachment}>{a}{b}</p>
