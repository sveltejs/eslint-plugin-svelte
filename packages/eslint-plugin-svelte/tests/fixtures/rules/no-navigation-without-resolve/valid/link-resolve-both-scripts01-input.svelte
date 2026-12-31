<script context="module" lang="ts">
	import { goto } from '$app/navigation';
	import * as paths from '$app/paths';

	const { asset } = paths;
	const guide = asset('/guide.pdf');
	const link = paths.resolve;
	let count = 0;
	const inner = link;
	export function open() {
		goto(link('/a'));
		goto(inner('/a'));
	}
</script>

<script lang="ts">
	import { local } from './local';

	let asset = local;
	asset = guide;
	export let link = local;
	// Declared again with the same resolver, through a constant of the module script.
	const count = inner;
</script>

<a href={guide}>{asset}{link}</a>
<a href={count('/a')}>A</a>
<a href={inner('/a')}>A</a>
