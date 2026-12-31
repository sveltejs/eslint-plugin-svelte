<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: any } = $props();

	let user = $state(data.user);
	$effect(() => {
		user = data.user;
	});
	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const byId = a.reduce((all: any, row: Row) => ({ ...all, [row.id]: row }), {});
	byId.first.name = '';

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	Object.assign(b, data.extra);

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const copy = Object.assign({} as any, c);
	copy.first.name = '';
</script>

<Child {...{ title: user.name }} />
{b.length}
