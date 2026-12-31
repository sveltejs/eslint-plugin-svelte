<script>
	import { getContext, onMount } from 'svelte';
	import { register } from './register.js';

	// It is not certain when these functions are called, so the rule ignores them.
	register(() => getContext('a'));
	onMount(() => {
		register(() => getContext('b'));
	});

	const defer = (callback, schedule = queueMicrotask) => {
		schedule(() => getContext('c'));
		setTimeout(callback);
	};
	defer(() => getContext('d'));

	const actions = { save: () => getContext('e') };
	const [first] = [() => getContext('f')];
	const items = Array.from([{ run: () => getContext('g') }], (item) => ({ ...item, run() {} }));
	class Model {
		value = getContext('h');
		save() {
			getContext('i');
		}
	}
	const model = new Model();
	const createHandler = () => () => getContext('j');
	const withDefault = (value = getContext('k')) => value;
	let assigned = () => getContext('l');
	assigned = () => {};
	export let onselect = () => getContext('m');
	let render = () => '';
	const update = () => {
		// The template can call it with an active component.
		const memo = register(() => getContext('n'));
		render = memo;
	};
</script>

<button on:click={actions.save} on:focus={first}>Save</button>
<button on:click={() => new Model()} on:focus={() => model.save()}>Save</button>
<button on:click={createHandler()} on:focus={() => withDefault(1)}>Save</button>
<button on:click={assigned} on:focus={onselect} on:blur={update}>{render()}</button>
{#each items as { run }}
	<button on:click={run}>Run</button>
{/each}
<!-- The component or the spread attribute can use another function. -->
<Child onready={() => getContext('o')} on:ready={() => getContext('p')} />
<button onclick={() => getContext('q')} {...{ onclick: () => {} }}>Replaced</button>
