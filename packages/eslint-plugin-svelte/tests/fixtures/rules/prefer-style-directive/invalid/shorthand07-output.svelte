<script>
	export let c = true;
	export let radius = '8px';
	export let w = '1px';
</script>

<!-- `corner` also sets the radius: no fix -->
<div style:corner="16px bevel" style="border-radius: {radius}">1</div>
<div style:corner-top="16px bevel" style="border-top-left-radius: {radius}">2</div>
<div style:corner-top-left="16px bevel" style="border-top-left-radius: 8px">3</div>
<div style="corner: 16px bevel; border-radius: {radius}">4</div>
<!-- A property that is not known can be a shorthand: no fix -->
<div style="new-shorthand: 1px; width: {w}">5</div>
<div style:new-shorthand="1px" style="width: 2px">6</div>
<div style="new-shorthand: {w}; color: red">7</div>
<!-- Static values keep the order, so the names do not matter: fix -->
<div style:corner="16px bevel" style:border-radius="8px">8</div>
<div style:new-shorthand="1px" style:width="2px" style:color="red">9</div>
<!-- Nothing else sets a custom property: fix -->
<div style:--w="{w}" style:new-shorthand="1px">10</div>
<!-- The same group, but known to be independent: fix -->
<div style:border-color="{w}" style:border-width="1px" style:border-radius="{w}">11</div>
<div style:border-top="{w} solid" style:border-bottom="1px solid">12</div>
<div style:font-size="{w}" style:font-weight="bold" style:line-height="{c ? 1 : 2}">13</div>
<div style:top="{w}" style:left="{w}" style:width="{w}" style:min-width="1px" style:margin-block="{w}" style:margin-inline="1px">14</div>
<!-- The same group: no fix -->
<div style="border-color: {w}; border-top: 1px solid">15</div>
<div style="border-top-color: {w}; border-color: red">16</div>
<div style="margin-block: {w}; margin-top: 1px">17</div>
<div style="font-size: {w}; font: 1em serif">18</div>
