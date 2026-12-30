<script>
	const { data } = $props();
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let users = $state(data.users);
	$effect(() => {
		users = data.users;
	});
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	items.forEach(function mark() {
		arguments[0].done = true;
	});
	users.forEach(function mark() {
		const run = () => (arguments[0].done = true);
		run();
	});
	posts.forEach(function mark(post, get = () => arguments[0]) {
		get().done = true;
	});
</script>

<p>{items.length} {users.length} {posts.length}</p>
