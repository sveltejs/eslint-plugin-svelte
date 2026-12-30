<script>
	import Child from './Child.svelte';
	const { data } = $props();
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
	const helper = {
		toJSON() {
			this.user.name = 'a';
		}
	};
	JSON.stringify({ ...helper, user });
	JSON.stringify({
		post,
		toJSON() {
			this.post.name = 'a';
		}
	});
</script>

<Child class={{ item }} />
