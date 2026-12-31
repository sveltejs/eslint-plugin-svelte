<script>
	import { getContext, onDestroy } from 'svelte';

	function listen(...args) {
		window.addEventListener(...args);
	}
	listen('click', () => getContext('user')); // error

	const start = (...args) => setTimeout(...args, 100);
	start(() => getContext('user')); // error

	const listenTo = (type, ...rest) => addEventListener(type, ...rest);
	listenTo('click', () => getContext('user')); // error
	const listenApplied = (...args) => addEventListener.apply(window, args);
	listenApplied('click', () => getContext('user')); // error
	setTimeout(...[() => getContext('user'), 100]); // error
	addEventListener(...['click'], () => getContext('user')); // error

	function defer(schedule, fn) {
		schedule(fn);
	}
	defer(queueMicrotask, () => getContext('user')); // error
	defer(onDestroy, () => getContext('user')); // error
	const deferTwice = (schedule, fn) => defer(schedule, fn);
	deferTwice(queueMicrotask, () => getContext('user')); // error

	const deferWith = ({ schedule = setTimeout } = {}, fn) => schedule(fn);
	deferWith({}, () => getContext('user')); // error
	deferWith({ schedule: queueMicrotask }, () => getContext('user')); // error
	const deferFirst = (...args) => args[0](args[1]);
	deferFirst(queueMicrotask, () => getContext('user')); // error
</script>
