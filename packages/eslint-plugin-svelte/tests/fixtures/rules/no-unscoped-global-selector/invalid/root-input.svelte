<div class="a"><p class="b">text</p></div>

<style>
	:root :global(.x) {
		color: red;
	}

	:root:is(.a, .b) :global(.x) {
		color: red;
	}
</style>
