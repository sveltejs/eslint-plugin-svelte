<script>
	import { resolve } from '$app/paths';
	const paths = { home: resolve('/home') };
	const arrow = { home: resolve('/home') };
	const others = { home: resolve('/home'), count: [1] };
	const target = {};
	target.home = others.home;
	function getHome() {
		return paths.home;
	}
	const getArrow = () => arrow.home;
	const getObject = () => ({ all: [others.home], first: target ? others.home : '' });
	function* all() {
		yield others.home;
		throw others.home;
	}
</script>

<a href={paths.home}>{getHome()}</a>
<a href={arrow.home}>{getArrow()}</a>
<a href={others.home}>{all()}{getObject()}</a>
