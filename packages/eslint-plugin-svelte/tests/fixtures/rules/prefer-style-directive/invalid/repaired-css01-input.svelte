<!-- Browsers and CSS parsers repair these declarations in different ways: no fix -->
<div style="_display: none; color: red">1</div>
<div style="*display: none; color: red">2</div>
<div style="margin-top: 1px; margin left: 5px">3</div>
<div style="color: red; :display: none">4</div>
<div style="display: var(--hidden, none">5</div>
<div style="--gap: 4px display: none; padding: var(--gap)">6</div>

<!-- Svelte 3 and 4 change the spaces of an attribute: no fix -->
<div style="padding: 4px 8px">7</div>
<div style="background: url('Blue  Sky.png')">8</div>
<div style="color: red">9</div>
<div style="--gap 0; padding: var(--gap, 8px)">10</div>
<div style="padding; color: red">11</div>
