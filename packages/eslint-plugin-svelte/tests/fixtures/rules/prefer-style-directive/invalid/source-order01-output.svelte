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
<div style:background="red" style:background-position="center" style:background-position-x="10px">1</div>
<div style:padding="4px" style:padding-left="12px" style:padding-inline-start="16px">2</div>
<div
	style:padding="4px" style:color="{palette('label')}" style:background="{palette('fill')}" style:padding-left="1rem"
>
	3
</div>
<div style:padding-left="1px" style:color="{w}" style:padding="4px" title="a" style:padding-top="2px">4</div>
<!-- More declarations than the number of passes of ESLint -->
<div
	style:padding="1px" style:color="red" style:width="1px" style:height="1px" style:top="1px" style:left="1px" style:right="1px" style:bottom="1px" style:opacity="1" style:order="1" style:z-index="1" style:padding-left="2px"
>
	5
</div>
<!-- Svelte evaluates the attribute before the directives: no fix if both are dynamic -->
<div style:background={palette('fill')} style={palette('label') ? 'color: red' : ''}>6</div>
<div style:background={w} style="color: {w}">7</div>
<div style:background="red" style:color="{w}">8</div>
<div style:background={w} style:color="red">9</div>
<div style:color="{w}" style:background={w}>10</div>
