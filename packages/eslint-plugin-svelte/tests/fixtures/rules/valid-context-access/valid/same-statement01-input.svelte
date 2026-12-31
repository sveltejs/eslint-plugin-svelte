<script>
	import { getContext, setContext } from 'svelte';

	// This call fails, but the rule does not check the order in a destructuring assignment.
	async function defaultValue(promise) {
		const { theme = getContext('theme') } = await promise;
		return theme;
	}

	async function earlier(promise) {
		return [getContext('a'), await promise];
	}

	defaultValue();
	earlier();

	setContext('name', await Promise.resolve('a'));
	console.log(await Promise.resolve('a'), getContext('user'));
</script>
