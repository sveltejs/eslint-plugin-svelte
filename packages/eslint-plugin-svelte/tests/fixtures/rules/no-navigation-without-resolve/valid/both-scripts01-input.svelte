<script context="module" lang="ts">
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';

	const href = '/home';
	const link = resolve('/home');
	export function go() {
		goto(link);
	}
</script>

<script lang="ts">
	export let href: string;
	const link = '/home';
</script>

<a {href}>Home</a>
