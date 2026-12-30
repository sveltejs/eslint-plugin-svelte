<script lang="ts">
	type Link = { href: string; onclick?: () => void; items: string[] };
	const link: Link = { href: '/home', onclick: () => {}, items: [] };
	const casted: Link = { href: '/home', onclick: () => {}, items: [] };
	const chained: Link = { href: '/home', onclick: () => {}, items: [] };
	const asserted: Link = { href: '/home', onclick: () => {}, items: [] };
	const pushed = ['/home'];
	const either = ['/home'];
	function click() {
		link.onclick!();
		(casted.onclick as () => void)();
		(chained?.onclick)();
		(<() => void>asserted.onclick)();
		(pushed.push as (value: string) => void)('/other');
		(either ?? []).push!('/other');
	}
</script>

<a href={link.href} onclick={click}>Home</a>
<a href={casted.href}>Home</a>
<a href={chained.href}>Home</a>
<a href={asserted.href}>Home</a>
<a href={pushed[0]}>Home</a>
<a href={either[0]}>Home</a>
