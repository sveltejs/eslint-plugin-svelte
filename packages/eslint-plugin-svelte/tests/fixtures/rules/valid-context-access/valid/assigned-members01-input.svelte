<script>
	import { getContext } from 'svelte';

	const config = { actions: {} };
	config.actions.onclick = () => getContext('user');
	console.log(config.actions.onclick());

	const handlers = [];
	handlers[0] = () => getContext('user');
	handlers[0]();

	const added = {};
	added.actions = {};
	added.actions.onclick = () => getContext('user');
	added.actions.onclick();

	const replaced = { actions: {} };
	replaced.actions.save = () => getContext('user');
	replaced.actions = { save: () => {} };
</script>

<button on:click={replaced.actions.save}>Save</button>
<button on:click={handlers[1]}>Save</button>
