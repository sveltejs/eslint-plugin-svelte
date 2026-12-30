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
<!-- The value can have other declarations: no fix -->
<div style="padding: 4px; color: red{extra}; padding-left: 2px">6</div>
<div style="width: 10px{extra}">7</div>
<div style="width: calc(1px + 2px){extra}">8</div>
<!-- A part of a value: fix -->
<div style="width: 1{w}; height: calc({w} + 1px); transform: translateX({w}) scale(1)">9</div>
