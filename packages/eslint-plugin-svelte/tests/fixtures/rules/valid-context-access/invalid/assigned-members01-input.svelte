<script>
	import { getContext } from 'svelte';

	const config = { actions: {} };
	config.actions.save = () => getContext('user'); // error
	const { actions } = config;

	const handlers = [];
	handlers[0] = () => getContext('user'); // error

	const elements = { button: document.createElement('button') };
	elements.button.onclick = () => getContext('user'); // error

	class Model {}
	const model = new Model();
	model.save = () => getContext('user'); // error
</script>

<button on:click={actions.save}>Save</button>
<button on:click={handlers[0]}>Save</button>
<button on:click={model.save}>Save</button>
