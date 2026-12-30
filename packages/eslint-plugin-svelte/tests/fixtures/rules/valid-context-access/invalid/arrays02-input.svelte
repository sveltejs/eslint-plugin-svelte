<script>
	import { getContext } from 'svelte';

	const actions = ['save'].flatMap((name) => [{ run: () => getContext(name) }]); // error
	const flat = ['save'].flatMap((name) => () => getContext(name)); // error
	const nested = ['save'].flatMap((name) => ['a'].map(() => () => getContext(name))); // error
	const created = Array.from(['save'], (name) => ({ run: () => getContext(name) })); // error
	const copied = Array.from([() => getContext('copied')]); // error

	const handlers = ['save', 'open'].map((name) => () => getContext(name)); // error
	const all = [() => {}, ...handlers, () => {}];
	const saves = ['save'].map((name) => () => getContext(name)); // error
	const first = [...saves, () => {}];
	const unknown = Object.keys({}).map((name) => () => getContext(name)); // error
	const last = [() => {}, ...unknown];
	const appended = [...handlers, () => getContext('last')]; // error
</script>

{#each actions as action}
	<button on:click={action.run}>Click</button>
{/each}
{#each created as { run }}
	<button on:click={run}>Click</button>
{/each}
<button on:click={flat[0]}>Click</button>
<button on:click={nested[2]}>Click</button>
<button on:click={copied[0]}>Click</button>
<button on:click={all[2]}>Click</button>
<button on:click={first[0]}>Click</button>
<button on:click={last[1]}>Click</button>
<button on:click={appended[2]}>Click</button>
