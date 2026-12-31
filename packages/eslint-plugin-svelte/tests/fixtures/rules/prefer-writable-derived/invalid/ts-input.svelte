<script lang="ts">
	import type { Row } from './types.js';

	const { data }: { data: any } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});

	const rows = $derived((a as Row[]).filter((row): row is Row => row !== null));
	type B = typeof b;
	const name = b!.name satisfies B;
</script>

{rows.length}{name}
