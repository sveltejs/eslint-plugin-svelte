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
	(() => user)().name = '';

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const selected = (index: number) => a[index];
	selected(1).name = 'new';

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const getRows = () => b;
	const rows = $derived(getRows());

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const parsed = JSON.parse(data.json, (key: string, value: unknown) =>
		key === 'row' ? c.find((row: Row) => row.id === value) : value
	);
	parsed.row.name = '';
</script>

{user.name}
<Child {rows} />
