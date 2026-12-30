<script>
	import { getContext } from 'svelte';

	const after = (ms) => (fn) => setTimeout(fn, ms);
	const later = after(0);
	later(() => getContext('user')); // error
	after(0)(() => getContext('user')); // error

	function createScheduler(ms) {
		const schedule = (fn) => setTimeout(fn, ms);
		return { schedule, nested: () => schedule };
	}
	const { schedule } = createScheduler(0);
	schedule(() => getContext('user')); // error
	createScheduler(0).nested()(() => getContext('user')); // error

	const getTimer = () => setTimeout;
	getTimer()(() => getContext('user')); // error

	class Scheduler {
		create() {
			return (fn) => setTimeout(fn);
		}
	}
	const scheduler = new Scheduler();
	scheduler.create()(() => getContext('user')); // error
</script>
