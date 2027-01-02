<script>
	import { writable } from 'svelte/store';

	let { update } = writable(0);
	update = (fn) => fn({ count: 0 });
	update((draft) => {
		draft.count++;
	});
</script>
