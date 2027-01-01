<script lang="ts">
	import { page, items } from './state.svelte.js';

	let count = $state(1);
	const counter = {
		get doubled() {
			return count * 2;
		}
	};

	const { doubled } = $derived(counter);
	let { params } = $derived(page);
	let [first] = $derived(items);
	let { url } = $derived(page) as { url: URL };
</script>

{doubled}{params}{first}{url}
