<script>
	import { getContext } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { preventDefault, run } from 'svelte/legacy';

	const createHandler = () => getContext('a');
	preventDefault(createHandler);
	run(() => {
		getContext('b');
	});
	const watch = (node, name) => ({
		update() {
			getContext(name);
		}
	});
	$effect.root(() => {
		$effect(() => {
			getContext('c');
		});
	});
	let value = $state('x');
</script>

<p {@attach fromAction(watch, () => getContext('d'))}>Text</p>
<select bind:value={() => getContext('forced') ?? value, (v) => (value = v)}>
	<option>x</option>
	<option>y</option>
</select>
