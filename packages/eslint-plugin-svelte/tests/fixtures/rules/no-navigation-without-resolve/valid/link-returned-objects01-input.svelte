<script>
	const paths = { nested: { home: '/home' } };
	const arrow = { home: '/home' };
	function getNested() {
		return paths.nested;
	}
	const getArrow = () => arrow;
	getNested().home = change();
	getArrow().home = change();
	function change() {
		return document.title;
	}
</script>

<a href={paths.nested.home}>Home</a>
<a href={arrow.home}>Home</a>
