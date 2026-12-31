<script lang="ts">
	import { resolve } from '$app/paths';

	type Route = typeof resolve;
	const Route = (path: string) => path;
	type Reassigned = string;
	let Reassigned = resolve;
	Reassigned = (path) => path;
	type Prop = string;
	export let Prop = resolve;
</script>

<a href={Route('/a')}>A</a>
<a href={Reassigned('/a')}>A</a>
<a href={Prop('/a')}>A</a>
