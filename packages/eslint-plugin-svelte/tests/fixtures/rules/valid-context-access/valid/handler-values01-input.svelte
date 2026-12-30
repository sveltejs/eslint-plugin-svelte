<script>
	import { getContext, onMount } from 'svelte';

	const config = {
		onclick: () => getContext('a'),
		get: () => getContext('b'),
		noop: () => {}
	};
	config.onclick();

	const overridden = { onclick: () => getContext('a'), onclick: () => {} };
	const spread = { ...config, onclick: () => {} };
	const { get, ...others } = config;
	get();

	const replaced = { run: () => getContext('a') };
	replaced.run();
	replaced.run = () => {};

	const list = [() => getContext('a'), () => {}];
	list[0]();

	class Model {
		value = getContext('a');
		load() {
			return getContext('b');
		}
	}
	const model = new Model();
	model.load();

	let { title = getContext('title'), format = () => getContext('format') } = $$props;

	onMount(() => {
		config.noop();
		list[1]();
		console.log(config, model.value);
	});
</script>

<button {...overridden}>{title}</button>
<button {...spread}>{format()}</button>
<button on:click={others.noop} on:focus={list[1]}>Text</button>
<button on:click={replaced.run}>Text</button>
