<!-- Svelte 3 and 4 copy these characters into a template literal: no fix -->
<div style="--icon: '\2713'">1</div>
<div style="--icon: '`'">2</div>
<div style="color: red; --icon: '\2713'">3</div>
<!-- fix -->
<div style:--icon="'a'" style:color="red">4</div>
