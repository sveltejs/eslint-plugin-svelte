<script>
	import { getContext, setContext } from 'svelte';

	// These calls fail, but the rule does not check the order in a statement.
	async function defaultValue(promise) {
		const { theme = getContext('theme') } = await promise;
		return theme;
	}

	async function optionalChain(promise) {
		return (await promise)?.theme ?? getContext('theme');
	}

	async function computedKey(settings, promise) {
		settings[await promise] = getContext('theme');
	}

	async function argument(promise) {
		setContext('theme', await promise);
	}

	async function declarations(promise) {
		const a = await promise,
			b = getContext('b');
		return [a, b];
	}

	async function condition(promise) {
		if (await promise) getContext('a');
	}

	async function forAwait(stream) {
		for await (const item of stream) getContext(item);
	}

	defaultValue();
	optionalChain();
	computedKey({});
	argument();
	declarations();
	condition();
	forAwait([]);
</script>
