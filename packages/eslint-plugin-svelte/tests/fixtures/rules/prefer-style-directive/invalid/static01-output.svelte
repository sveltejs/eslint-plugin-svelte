<!-- Static declarations: fix, in the order of the source code -->
<div style:margin="4px" style:margin-top="1px">1</div>
<div style:margin-top="1px" style:margin="4px">2</div>
<div style:width="1px" style:font-family="'Arial', sans-serif">3</div>
<div style:--x="red" style:--X="blue">4</div>
<div
	style:padding="1px" style:color="red" style:width="1px" style:height="1px" style:top="1px" style:left="1px" style:right="1px" style:bottom="1px" style:opacity="1" style:order="1" style:z-index="1" style:padding-left="2px"
>
	5
</div>

<!-- A property that is set twice: no fix -->
<div style="COLOR: red; color: blue">6</div>
<div style="color: red; width: 1px; color: blue">7</div>
<!-- `!important`: no fix -->
<div style="color: red !important; width: 1px">8</div>
<!-- Svelte handles this text in another way in a directive: no fix -->
<div style="color: a /* c */ b; width: 1px">9</div>
<div style='width: 1px; font-family: "Arial", sans-serif'>10</div>
<div style="width: 1px; background: url(a?b=1&c=2)">11</div>
<div style="color: red&#59; color: blue; width: 1px">12</div>
<div style="color: red; --icon: '\2713'">13</div>
<div style="color: red; --icon: '`'">14</div>
<div style="background: url(data:image/png;base64,AAAA); color: red">15</div>
