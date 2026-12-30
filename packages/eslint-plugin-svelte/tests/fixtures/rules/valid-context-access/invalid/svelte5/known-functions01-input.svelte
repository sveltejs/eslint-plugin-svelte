<script>
	import { getContext, setContext } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { handlers, once as onlyOnce, preventDefault, run } from 'svelte/legacy';

	function save() {
		getContext('a'); // error
	}
	function open() {
		getContext('b'); // error
	}
	run(() => {
		setContext('c', 1); // error
	});

	function watch() {
		setContext('d', 1); // error
		return {
			destroy() {
				getContext('e'); // error
			}
		};
	}

	async function load() {
		await Promise.resolve();
		const user = $derived.by(() => getContext('f')); // error
		console.log(user);
	}
	load();

	function start() {
		$effect.root(() => {
			$effect(() => {
				getContext('g'); // error
			});
		});
	}
	let value = $state('');
</script>

<button onclick={preventDefault(save)}>Save</button>
<button onclick={handlers(() => {}, onlyOnce(open))}>Open</button>
<button onclick={start}>Start</button>
<p {@attach fromAction(watch)}>Text</p>
<textarea bind:value={() => getContext('h') ?? value, (v) => (value = v)}></textarea><!-- error -->
