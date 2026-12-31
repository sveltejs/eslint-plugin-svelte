<script>
	export let w = 8;
	export let c = true;
	export let item = { size: 8 };
	export let extra = '; padding: 12px';
	const colors = new Map();
	function palette(key) {
		if (!colors.has(key)) colors.set(key, ['red', 'blue'][colors.size]);
		return colors.get(key);
	}
</script>

<!-- One interpolation, or one with a unit: fix -->
<div style="width: {w}">1</div>
<div style="width: {w}px">2</div>
<div style="width: {item.size}%;">3</div>
<div style="width: {w * 2}px">4</div>
<div style="width: {c ? '1px' : `${w}px`}">5</div>
<div style="width: {item['size']}">6</div>
<!-- Other text around the interpolation, so it can have other declarations: no fix -->
<div style="color: red{extra}">7</div>
<div style="color: red {extra}">8</div>
<div style="width: {w}px{extra}">9</div>
<div style="width: {w}px {extra}">10</div>
<div style="width: {w}{extra}">11</div>
<div style="width: calc({w}px + 1px)">12</div>
<div style="width: 1{w}">13</div>
<div style="font-family: '{w}'">14</div>
<!-- The value can be `false`: no fix, because Svelte does not remove the property -->
<div style="display: {c && 'none'}">15</div>
<div style="display: {!c}">16</div>
<div style="display: {c ? 'none' : c && 'flex'}">17</div>
<!-- A call can have side effects, and the fix can change the order of the calls: no fix -->
<svg><rect style="fill: {palette(1)}" stroke={palette(2)} /></svg>
<div style="width: {palette(1)}px">18</div>
<div style="width: {`${palette(1)}px`}">19</div>
<div style="width: {palette(1) ? '1px' : '2px'}">20</div>
<div style={palette(1) ? 'color: red' : ''}>21</div>
<div style="width: {(w = 1)}">22</div>
<!-- Svelte removes an empty custom property: no fix if it is dynamic -->
<div style="--compact: {c ? '' : 'initial'}">23</div>
<div style={c ? '--compact: 1px' : ''}>24</div>
<div style="display: flex; --compact: 1px">25</div>
