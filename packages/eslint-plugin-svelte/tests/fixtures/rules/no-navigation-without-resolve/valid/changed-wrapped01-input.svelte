<script lang="ts">
	let { data } = $props();
	const pushed = ['/home'];
	pushed.push!(data.href);
	const either = ['/home'];
	(either.unshift as (value: string) => void)(data.href);
	const casted = { href: '/home' };
	(casted.href as string) = data.href;
	const asserted = { href: '/home' };
	asserted.href! = data.href;
	const called = { href: '/home', set() {} };
	(called?.set)();
</script>

<a href={pushed[0]}>Home</a>
<a href={either[0]}>Home</a>
<a href={casted.href}>Home</a>
<a href={asserted.href}>Home</a>
<a href={called.href}>Home</a>
