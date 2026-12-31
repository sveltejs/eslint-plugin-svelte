<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import * as p from '$app/paths';

	const r = resolve as (path: string) => string;
	const ns = p satisfies object;
	const { asset } = p as typeof p;

	goto(r('/a'));
	goto(resolve!('/b'));
	goto(ns.resolve('/c'));
	goto((p as any).asset('/d'));
	goto(asset('/e'));
</script>
