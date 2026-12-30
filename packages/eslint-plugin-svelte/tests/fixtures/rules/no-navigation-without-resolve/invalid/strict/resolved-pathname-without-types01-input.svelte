<script lang="ts">
	import { goto } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';

	// `null + '?tab=1'` is not a resolved URL.
	function go(href?: ResolvedPathname) {
		goto(href + '?tab=1');
	}
	let {
		a,
		b,
		c = get(),
		d,
		e,
		f = '/home'
	}: {
		a?: ResolvedPathname;
		b: ResolvedPathname | null;
		c?: ResolvedPathname | null;
		d: ResolvedPathname | string;
		e: null;
		f?: ResolvedPathname;
	} = $props();

	goto(a + '?tab=1');
	goto(b + '?tab=1');
	goto(c + '?tab=1');
	goto(d);
	goto(e);
	goto(f);
	goto((get() as ResolvedPathname | null) ?? '/home');
</script>
