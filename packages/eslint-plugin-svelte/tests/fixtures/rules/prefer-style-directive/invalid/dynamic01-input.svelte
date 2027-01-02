<script>
	export let c = true;
	export let w = 8;
	export let style = 'color: blue';
	export let name = 'color';
	export let palette = (key) => key;
</script>

<!-- An update of a dynamic value works in another way in a directive: no fix -->
<div style="width: {w}px">1</div>
<div style="opacity: {w}">2</div>
<div style="color: {c ? 'red !important' : 'blue'}">3</div>
<div style="width: {!c && 40}px">4</div>
<div style="color: red {style}">5</div>
<div style="display: flex; color: {c && 'red'}">6</div>
<div style="color: red; {c ? 'width: 1px' : ''}">7</div>
<div style="{c ? 'color: red' : ''} !important; width: 1px">8</div>
<div style="color: red; {c && 'width: 1px'}">9</div>
<div style="color: red; {style}">10</div>
<div style="color: red; {name}: blue">11</div>
<svg><rect style="opacity: 1; fill: {palette(1)}" stroke={palette(2)} /></svg>
