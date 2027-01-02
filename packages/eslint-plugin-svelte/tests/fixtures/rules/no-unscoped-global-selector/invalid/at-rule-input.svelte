<div class="a"><p class="b">text</p></div>

<style>
	@media (min-width: 100px) {
		:global(.x) {
			color: red;
		}
	}

	:global(.y) {
		@media (min-width: 100px) {
			color: red;
		}
	}
</style>
