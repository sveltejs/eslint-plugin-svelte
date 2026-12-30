<script>
	export let w = '5px';
</script>

<!-- Static values keep the order: fix -->
<div style:margin="4px" style:margin-top="1px">1</div>
<div style:padding="4px" style:padding-left="12px" style:padding-right="2px">2</div>
<div style:padding="4px" style:padding-left="12px">3</div>
<!-- The new directive would win over the existing one: no fix -->
<div style:padding-left="12px" style="padding: 4px">4</div>
<!-- One of the values can be updated alone: no fix -->
<div style="padding: 4px" style:padding-left={w}>5</div>
<div style="padding: 4px" style:padding-top={w}>6</div>
<div style="padding: {w}" style:padding-left="12px">7</div>
<!-- `!important` stays in the attribute: no fix -->
<div style="margin-top: 1px !important; margin: 4px">8</div>
<!-- Independent properties with a common prefix: fix -->
<div style:transform="scale(2)" style:transform-origin="top left">9</div>
<div style:border="1px solid black" style:border-radius="4px">10</div>
<div style:background="{w}" style:background-blend-mode="multiply">11</div>
<!-- Legacy WebKit names: no fix -->
<div style:break-inside="auto" style="-webkit-column-break-inside: avoid">12</div>
<div style:margin-block="1px" style="-webkit-margin-before: 5px">13</div>
<div style:width="1px" style="-webkit-logical-width: 5px">14</div>
<!-- Other shorthands: no fix -->
<div style:rule-inset="1px" style="column-rule-inset: 2px">15</div>
<div style:rule-inset-start="1px" style="column-rule-inset-junction: 2px">16</div>
<div style:interest-delay="1s" style="interest-delay-start: 2s">17</div>
<!-- Another declaration overlaps: no fix for the independent ones either -->
<div style="gap: 4px; padding: {w}" style:row-gap={w}>18</div>
<div style="inset: {w}; top: 1px; color: red">19</div>
<div style="color: red; {w ? 'gap: 4px' : ''}; row-gap: 1px">20</div>
