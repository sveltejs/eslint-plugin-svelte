<script>
	import { goto } from '$app/navigation';
	import * as p from '$app/paths';

	const other = { resolve: (x) => x, asset: (x) => x };

	let ns = p;
	ns = other;
	const { resolve: r1 } = ns;

	const maybePaths = Math.random() > 0.5 ? p : other;
	const { asset: a1 } = maybePaths;
	const fallback = other || p;

	function nav(paths = p, resolve = p.resolve) {
		const { resolve: r2 } = paths;
		goto(paths.resolve('/a'));
		goto(r2('/b'));
		goto(resolve('/c'));
	}

	const { nested: { resolve: r3 } = p } = other;
	const { ...rest } = p;
	const cyclic = cyclic2;
	const cyclic2 = cyclic;
	let late;
	late = p;

	goto(rest.base('/k'));
	goto(cyclic.resolve('/l'));
	goto(late.resolve('/m'));
</script>
