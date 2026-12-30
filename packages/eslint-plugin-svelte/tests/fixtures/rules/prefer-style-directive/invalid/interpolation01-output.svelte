<script>
	export let w = 8;
	export let c = true;
	export let extra = '; padding: 12px';
</script>

<!-- The interpolation can have other declarations: no fix for the whole element -->
<div style="padding: 4px; color: red{extra}; opacity: 1">1</div>
<div style="width: 8px{extra}">2</div>
<div style="width: {w}px{extra}">3</div>
<div style="width: {w}{extra}">4</div>
<div style="width: calc(1px + 2px){extra}">5</div>
<div style="width: 1{w}">6</div>
<div style="font-family: '{w}'">7</div>
<div style="color: var(--{w})">8</div>
<!-- A whole value, or a number with a unit: fix -->
<div style:width="{w}">9</div>
<div style:width="{w}px" style:height="{w}%">10</div>
<div style:padding="{w}px 1px {w}em" style:transform="translate({w}px, {w}px) scale({w})">11</div>
<div style:aspect-ratio="{w}/{w}" style:background="url({extra})">12</div>
<!-- Svelte removes an empty custom property: no fix if it is dynamic -->
<div style="display: flex; --compact: {c ? '' : 'initial'}; padding: var(--compact, 8px)">13</div>
<div style="display: flex; {c ? '--compact: 1px' : ''}">14</div>
<div style:display="flex" style:--compact="1px">15</div>
