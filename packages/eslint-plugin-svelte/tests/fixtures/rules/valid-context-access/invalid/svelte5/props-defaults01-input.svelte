<script>
	import { setContext } from 'svelte';

	const create = () => setContext('theme', 'dark'); // error
	let {
		theme = setContext('theme', 'light'), // error
		mode = $bindable(setContext('mode', 'light')), // error
		other = create()
	} = $props();
	const { a = setContext('a', 1) } = $derived.by(() => ({})); // error
</script>

{theme}
{mode}
{other}
{a}
