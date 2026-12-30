<script>
	export let w = '1px';
	export let extra = '; padding: 12px';
	const colors = new Map();
	function palette(key) {
		if (!colors.has(key)) colors.set(key, ['red', 'blue'][colors.size]);
		return colors.get(key);
	}
</script>

<!-- All the directives are in the order of the source code -->
<div style="background: red; background-position: center; background-position-x: 10px">1</div>
<div style="padding: 4px; padding-left: 12px; padding-inline-start: 16px">2</div>
<div
	style="padding: 4px; color: {palette('label')}; background: {palette('fill')}; padding-left: 1rem"
>
	3
</div>
<div style="padding-left: 1px; color: {w}; padding: 4px" title="a" style:padding-top="2px">4</div>
<!-- More declarations than the number of passes of ESLint -->
<div
	style="padding: 1px; color: red; width: 1px; height: 1px; top: 1px; left: 1px; right: 1px; bottom: 1px; opacity: 1; order: 1; z-index: 1; padding-left: 2px"
>
	5
</div>
<!-- Svelte evaluates the attribute before the directives: no fix if both are dynamic -->
<div style:background={palette('fill')} style={palette('label') ? 'color: red' : ''}>6</div>
<div style:background={w} style="color: {w}">7</div>
<div style:background="red" style="color: {w}">8</div>
<div style:background={w} style="color: red">9</div>
<div style="color: {w}" style:background={w}>10</div>
