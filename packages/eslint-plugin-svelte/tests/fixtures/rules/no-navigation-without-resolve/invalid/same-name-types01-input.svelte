<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve, base as Base } from '$app/paths';
	import { page as Page } from '$app/state';
	import type { ResolvedPathname } from '$app/types';

	type Base = string;
	interface Page {
		id: number;
	}
	interface Resolve {
		path: string;
	}
	type Home = string;
	const Home = '/home';
	type Links = Record<string, string>;
	const Links = { home: '/home' };
	type Count = number;
	const Count = 0;
	type URL = globalThis.URL;
	const url = new URL('/home', Page.url);

	goto(Home);
	goto(Links.home);
	goto(Count || '/home');
	goto(url);
	goto(Base + '/home');
	goto(Page.url);
</script>

{#each [Links] as Links}
	<a href={Links.home}>Home</a>
{/each}
