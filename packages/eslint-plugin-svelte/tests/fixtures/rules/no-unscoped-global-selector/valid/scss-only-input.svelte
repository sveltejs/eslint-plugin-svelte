<div class="a"><p class="b">text</p></div>

<style lang="scss">
	@mixin title {
		:global(.x) {
			color: red;
		}
	}

	:global(.x) {
		$color: red;

		.a {
			color: $color;
		}
	}
</style>
