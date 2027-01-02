<script>
	import { getContext } from 'svelte';

	// Svelte restores the component after an `await` in `$derived`.
	async function load() {
		const data = $derived((await Promise.resolve(null)) ?? getContext('fallback'));
		return () => data;
	}
	load();

	function setup() {
		const value = $derived(getContext('answer'));
		return () => value;
	}
	const getAnswer = setup();

	class Model {
		value = $derived(getContext('answer'));
	}
	const model = new Model();

	const { a = getContext('a') } = $derived({});
</script>

{getAnswer()}
{model.value}
{a}
