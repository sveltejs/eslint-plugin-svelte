<script lang="ts">
	import { writable } from 'svelte/store';
	const { data }: { data: any } = $props();
	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let post = $state(data.post);
	$effect(() => {
		post = data.post;
	});
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	const { subscribe, set } = writable();
	const picked = {
		subscribe,
		set(value) {
			value.selected = true;
			set(value);
		}
	};
	const matcher = writable({ includes: (value) => (value.done = true) });
	function pick() {
		if ($picked !== user) $picked = user;
		[$picked] = [post];
		$matcher.includes(item);
	}
</script>

<button onclick={pick}>{user.selected} {post.selected} {item.done}</button>
