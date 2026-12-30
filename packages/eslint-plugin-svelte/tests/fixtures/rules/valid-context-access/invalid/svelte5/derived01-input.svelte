<script>
	import { getContext, setContext } from 'svelte';

	function setup() {
		const value = $derived(setContext('answer', 42)); // error
		return () => value;
	}
	const getAnswer = setup();

	class Model {
		value = $derived(setContext('answer', 42)); // error
	}
	const model = new Model();

	const { a = setContext('a', 1) } = $derived({}); // error

	async function load() {
		await Promise.resolve();
		const data = $derived(getContext('fallback')); // error
		return () => data;
	}
	load();

	async function loadNext() {
		const data = $derived((await Promise.resolve(null)) ?? getContext('fallback'));
		getContext('next'); // error
		return () => data;
	}
	loadNext();
</script>

{getAnswer()}
{model.value}
{a}
