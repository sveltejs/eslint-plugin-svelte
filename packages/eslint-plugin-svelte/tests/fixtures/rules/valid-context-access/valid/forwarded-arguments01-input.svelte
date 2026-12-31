<script>
	import { getContext } from 'svelte';

	const run = (callback) => callback();
	function defer(schedule, fn) {
		schedule(fn);
	}
	defer(run, () => getContext('user'));
	// Another call does not matter.
	defer(queueMicrotask, () => {});

	const forward = (...args) => run(...args);
	forward(() => getContext('user'));
	forward(
		() => {},
		() => getContext('unused')
	);

	// The first argument is not the listener.
	const listen = (...args) => addEventListener(...args);
	listen(() => getContext('type'), 'click');

	const unknown = getContext('arguments');
	addEventListener(...unknown, () => getContext('unknown'));

	const deferWith = ({ schedule = setTimeout } = {}, fn) => schedule(fn);
	deferWith({ schedule: run }, () => getContext('user'));
</script>
