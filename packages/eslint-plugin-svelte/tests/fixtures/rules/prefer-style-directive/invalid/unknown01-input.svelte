<script>
	export let c = true;
	export let w = '1px';
	export let style = 'color: blue';
	export let name = 'color';
	export let props = { style: 'color: blue' };
</script>

<!-- The interpolation can set any property: no fix -->
<div style="color: red; {c ? 'color: blue;' : ''} width: 3px;">1</div>
<div style="color: red; {name}: blue">2</div>
<div style="color: red; {style}">3</div>
<div style="color: red; {c ? 'width: 1px' : style}">4</div>
<div style="color: red; {style || 'width: 1px'}">5</div>
<div style="color: red; {`width: 1px; ${style}`}">6</div>
<div style="color: red; width: 1px{c ? '; color: blue' : ''}">7</div>
<div style="width: 1px; color: {c ? 'red !important' : 'blue'}">8</div>
<!-- The spread can have a `style`: no fix -->
<div style="color: red" {...props}>9</div>
<div {...props} style="color: red; width: 1px">10</div>
<!-- The source text is not the style: no fix -->
<div style="color: red; {c ? 'width: 1px;\ncolor: blue' : ''}">11</div>
<div style="color: red; {c && `width: 1px;\ncolor: blue`}">12</div>
<div style="color: red&#59; color: blue; width: 1px">13</div>
<!-- Not a ternary with an empty string, so it stays in the attribute: no fix -->
<div style="color: red; {c && 'width: 1px'}">14</div>
<div style="color: red; {c ? 'width: 1px' : `height: ${w}`}">15</div>
<!-- More than one declaration, and one is dynamic: no fix -->
<div style="color: {w}; width: {c ? '1px' : '2px'}">16</div>
<div style="color: red; {c ? 'width: 1px' : ''}">17</div>
