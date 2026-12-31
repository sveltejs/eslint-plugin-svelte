<script>
	import { resolve } from '$app/paths';
	import { custom } from './custom.js';

	let r = resolve;
	r = custom;
	let { s = resolve } = $props();
	const a = b;
	const b = a;
</script>

<a href={r('/home')}>Home</a>
<a href={s('/home')}>Home</a>
<a href={a('/home')}>Home</a>
