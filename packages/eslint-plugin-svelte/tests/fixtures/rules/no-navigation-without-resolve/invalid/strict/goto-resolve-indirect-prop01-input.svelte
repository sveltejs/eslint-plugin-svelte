<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import * as p from '$app/paths';
	import { writable } from 'svelte/store';

	export let r = resolve;
	export let ns = p;
	let renamed = resolve;
	export { renamed as url };
	const store = writable(p);
	const paths = p;

	goto(r('/a'));
	goto(ns.asset('/b'));
	goto(renamed('/c'));
	goto($store.resolve('/d'));
	goto($paths.resolve('/e'));
</script>
