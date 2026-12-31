<script>
	import { getContext } from 'svelte';

	async function consume(reader) {
		for (let chunk; !(chunk = await reader.read()).done; ) {
			console.log(chunk.value);
		}
		getContext('done')?.();
	}

	async function load(key) {
		const cache = {};
		cache[await key] ??= [];
		return getContext('theme');
	}

	consume(new ReadableStream().getReader());
	load(Promise.resolve('user'));
</script>
