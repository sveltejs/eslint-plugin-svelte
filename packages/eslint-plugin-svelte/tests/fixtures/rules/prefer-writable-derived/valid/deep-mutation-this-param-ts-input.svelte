<script lang="ts">
	const { data }: { data: any } = $props();
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	rows.forEach(
		function (this: { done: boolean }, row) {
			row.done = this.done;
		},
		{ done: true }
	);
	items.reduce(function (this: void, last, item) {
		if (last) last.done = true;
		return item;
	}, null);
	Array.from(posts, function (this: void, post: any) {
		post.done = true;
	});
</script>

<p>{rows[0].done}</p>
