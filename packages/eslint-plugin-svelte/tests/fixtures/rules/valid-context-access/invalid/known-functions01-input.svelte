<script>
	import { getContext, setContext } from 'svelte';

	const api = setContext('api', {
		save() {
			getContext('a'); // error
		}
	});

	const target = new EventTarget();
	target.addEventListener('open', {
		handleEvent() {
			getContext('b'); // error
		}
	});
	class Listener {
		handleEvent() {
			getContext('c'); // error
		}
	}
	window.addEventListener('open', new Listener());

	const compare = (a, b) => (getContext('d') ?? 1) * (a - b); // error
	const compare2 = (a, b) => (getContext('e') ?? 1) * (a - b); // error

	const fields = { name: '' };
	const key = () => getContext('f') ?? 'name'; // error
	let element = {};
</script>

<button on:click={api.save}>Save</button>
<button on:click={() => [2, 1].sort(compare)}>Sort</button>
<button on:click={() => [2, 1].toSorted(compare2)}>Sort</button>
<input bind:value={fields[key()]} />
<input bind:this={element[getContext('g')]} /><!-- error -->
<Child bind:value={fields[getContext('h')]} /><!-- error -->
