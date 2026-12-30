<script>
	import { getContext, onMount, setContext } from 'svelte';

	function open() {
		getContext('open'); // error
	}

	const actions = {
		save: () => getContext('save'), // error
		remove() {
			getContext('remove'); // error
		},
		unused: () => getContext('unused')
	};
	const { save: onSave } = actions;

	const nested = { dialog: { close: () => getContext('close') } }; // error

	const base = { onclick: () => getContext('base') }; // error
	const attributes = { ...base, class: 'button' };

	const items = [
		{ label: 'a', run: () => getContext('a') }, // error
		{ label: 'b', run: () => getContext('b') } // error
	];

	const [first] = [() => getContext('first')]; // error

	const later = {};
	later.run = () => getContext('later'); // error

	class Model {
		save = () => getContext('model-save'); // error
		remove() {
			getContext('model-remove'); // error
		}
		static open() {
			getContext('model-open'); // error
		}
		field = getContext('field');
	}
	const model = new Model();

	class Lazy {
		field = getContext('lazy'); // error
		constructor() {
			setContext('lazy', this); // error
		}
	}

	const createHandler = (name) => () => getContext(name); // error

	export let onselect = () => getContext('select'); // error
	let { onpaste = () => getContext('paste') } = $$props; // error

	window.onresize = () => getContext('resize'); // error

	for (const hook of [() => getContext('hook')]) onMount(hook); // error
</script>

<button {...{ onclick: open }}>Open</button>
<button {...attributes}>Base</button>
<button on:click={onSave}>Save</button>
<button on:click={actions.remove}>Remove</button>
<button on:click={() => nested.dialog.close()}>Close</button>
{#each items as { label, run }}
	<button on:click={run}>{label}</button>
{/each}
<button on:click={first}>First</button>
<button on:click={later.run}>Later</button>
<button on:click={model.save}>Save</button>
<button on:click={() => model.remove()}>Remove</button>
<button on:click={Model.open}>Open</button>
<button on:click={() => new Lazy()}>Lazy</button>
<button on:click={createHandler('a')}>Create</button>
<button on:click={onselect} {onpaste}>Select</button>
