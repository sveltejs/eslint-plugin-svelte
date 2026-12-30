<script>
	export let c = true;
	export let w = '1px';
	let value = 'a';
</script>

<div style:color|important={c ? 'red' : null}>1</div>
<div style:color|important={c ? null : 'red'}>2</div>
<div style:width="1px" style:color|important={c ? 'red' : null}>3</div>
<div style:--accent|important={c ? 'red' : null} style:color="var(--accent, blue)">4</div>
<!-- It stays in the attribute: no fix -->
<div style="color: red !important">5</div>
<div style="color: red !important; width: 1px">6</div>
<!-- The text around the ternary: no fix -->
<div style="{c ? 'color: red' : ''} !important;">7</div>
<div style="{c ? 'color: red' : ''} !important; width: 1px">8</div>
<div style="width: 1px; {c ? 'color: red' : ''}{c ? 'height: 1px' : ''}">9</div>
<!-- An existing directive in another case: no fix -->
<div style={c ? 'COLOR: red !important' : ''} style:color="blue">10</div>
<!-- `|important` is lost on the server: no fix -->
<select bind:value style={c ? 'color: red !important' : ''}><option>11</option></select>
<select {value} style={c ? 'color: red !important' : ''}><option>12</option></select>
<select value="a" style={c ? 'color: red !important' : ''}><option>13</option></select>
<select defaultValue="a" style={c ? 'color: red !important' : ''}><option>14</option></select>
<select><option style={c ? 'color: red !important' : ''}>15</option></select>
<input defaultValue="a" style={c ? 'color: red !important' : ''} />
<input type="checkbox" defaultChecked style={c ? 'color: red !important' : ''} />
<div {...{}} style={c ? 'color: red !important' : ''}>16</div>
<!-- These elements keep it: fix -->
<select style:color|important={c ? 'red' : null}><option>17</option></select>
<select bind:value style:color={c ? 'red' : null}><option>18</option></select>
<input bind:value style:color|important={c ? 'red' : null} />
<svelte:element this={'option'} style:color|important={c ? 'red' : null}>19</svelte:element>
<!-- Svelte evaluates the values with `|important` last: no fix -->
<div style="{c ? 'color: red !important' : ''}; width: {w}">20</div>
<div style="{c ? 'color: red !important' : ''}" style:width={w}>21</div>
<div style:width="{w}" style:color|important={c ? 'red' : null}>22</div>
