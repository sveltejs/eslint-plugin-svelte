<!-- Svelte 5 SSR breaks these styles when there is a directive: no fix -->
<div style='width: 1px; font-family: "Arial", sans-serif'>1</div>
<div style="width: 1px; background: url(a?b=1&c=2)">2</div>
<div style="background: url(a?b=1&c=2)">3</div>
<!-- fix -->
<div style:width="1px" style="font-family: 'Arial', sans-serif">4</div>
