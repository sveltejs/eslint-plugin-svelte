<script module>
	const config = await Promise.resolve({});
</script>

<script>
	import { getContext, setContext } from 'svelte';

	setContext('config', config);
	const a = await Promise.resolve(),
		b = getContext('a');
	const c = $derived((await Promise.resolve(a)) ?? getContext('b'));
	try {
		await Promise.resolve();
	} catch {}
	const d = getContext('c');
</script>

<p>{b} {c} {d} {(await Promise.resolve()) ?? getContext('d')}</p>
