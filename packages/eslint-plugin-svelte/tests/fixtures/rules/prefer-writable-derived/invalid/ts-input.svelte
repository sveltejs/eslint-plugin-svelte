<script lang="ts">
	import type { Row } from './types.js';

	const { data }: { data: { row: any } } = $props();

	let row = $state(data.row);
	$effect(() => {
		row = data.row;
	});
	type Name = typeof row.name;
	const rows = $derived(
		([row as Row | null].filter((item): item is Row => item !== null) as Row[]).sort()
	);
	const name = row!.name satisfies Name;
</script>

<input bind:value={row!} />
{rows.length}{name}
