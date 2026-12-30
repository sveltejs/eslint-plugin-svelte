<script>
	import { getContext, onMount } from 'svelte';

	const actions = [{ run: () => getContext('a') }]; // error
	const all = [{ run: () => {} }, ...actions];

	const mapped = ['save', 'cancel'].map((name) => ({ name, run: () => getContext(name) })); // error

	const createAction = (name) => ({ run: () => getContext(name) }); // error
	const [first] = ['save'].map(createAction);

	const [, second] = [0, ...[() => getContext('b')]]; // error
	onMount(second);

	const copied = [...['c'].map((name) => () => getContext(name))]; // error
	onMount(copied[0]);
</script>

{#each all as action}
	<button on:click={action.run}>Open</button>
{/each}
{#each mapped as { name, run }}
	<button on:click={run}>{name}</button>
{/each}
<button on:click={first.run}>First</button>
