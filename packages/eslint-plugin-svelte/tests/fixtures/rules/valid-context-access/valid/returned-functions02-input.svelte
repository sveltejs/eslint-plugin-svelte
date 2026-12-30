<script>
	import { getContext } from 'svelte';

	const now = (value) => (callback) => callback(value);
	now(1)(() => getContext('user'));
	const run = now(1);
	run(() => getContext('user'));

	// It is unknown which function this returns.
	const choose = (isLate) => {
		if (isLate) return (callback) => setTimeout(callback);
		return (callback) => callback();
	};
	choose(false)(() => getContext('user'));

	const load = async () => (callback) => callback();
	load().then((callback) => callback);

	const loop = () => loop();
	loop()(() => getContext('user'));

	const identity = (value) => value;
	identity((callback) => callback())(() => getContext('user'));
</script>
