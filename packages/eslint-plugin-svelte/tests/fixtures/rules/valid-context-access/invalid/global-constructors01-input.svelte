<script>
	import { getContext } from 'svelte';

	const image = new window.Image();
	image.addEventListener('load', () => getContext('a')); // error
	const promise = new globalThis.Promise((resolve) => resolve(1));
	promise.then(() => getContext('b')); // error
	new self.Promise(() => {}).then(() => getContext('c')); // error
	setTimeout(() => {
		new window.Promise(() => getContext('d')); // error
	});
	const target = new globalThis.window.EventTarget();
	target.addEventListener('open', () => getContext('e')); // error
</script>
