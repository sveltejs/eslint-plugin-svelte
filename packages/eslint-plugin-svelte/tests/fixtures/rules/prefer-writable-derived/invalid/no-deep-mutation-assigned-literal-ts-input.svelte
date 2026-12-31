<script lang="ts">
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
	const byId = $derived(a.reduce((all: any, row: Row) => ({ ...all, [row.id]: row.name }), {}));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const flagged = $derived(b.map((row: Row) => ({ ...row, ...(data.all ? { on: row.active } : {}) })));

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const copies = $derived(c.map((row: Row) => Object.assign({}, row, { on: true })));
</script>

<button {...{ title: user.name, disabled: user.disabled }}>Save</button>
{byId.first}
{flagged.length}
{copies.length}
