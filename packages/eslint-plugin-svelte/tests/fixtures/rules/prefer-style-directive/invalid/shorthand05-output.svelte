<script>
	export let w = '5px';
	export let c = true;
	export let style = 'color: blue !important';
	export let name = 'color';
</script>

<!-- An earlier unknown style can be `!important`: no fix -->
<div style="{style}; color: red">1</div>
<div style="{name}: blue !important; color: red">2</div>
<div style="{style || 'width: 1px'}; color: red">3</div>
<div style:width={c ? '1px' : null} style:color="red">4</div>
<!-- Logical border shorthands: no fix -->
<div style:border-block="1px solid red" style="border-top-color: {w}">5</div>
<div style:border-block-color="red" style="border-block-start-color: {w}">6</div>
<div style:border-inline="1px solid red" style="border-width: {w}">7</div>
<div style:border-inline-width="1px" style="border-inline-end: {w} solid">8</div>
<!-- Not known to be independent: no fix -->
<div style:border-block="1px solid red" style="border-inline: {w} solid">9</div>
<div style:border-block-width="1px" style="border-block-color: {w}">10</div>
<!-- The same property in another case: no fix -->
<div style:color="red" style="COLOR: blue">11</div>
<div style:color="red" style={c ? 'COLOR: blue' : ''}>12</div>
<div style:COLOR="red" style="color: blue">13</div>
<!-- Custom properties are case-sensitive: fix -->
<div style:--a="red" style:--A="blue">14</div>
