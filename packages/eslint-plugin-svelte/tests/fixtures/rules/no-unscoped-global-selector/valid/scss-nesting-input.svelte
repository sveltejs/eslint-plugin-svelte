<div class="a"><p class="b">text</p></div>

<style lang="scss">
	:global(.x) {
		&.a {
			color: red;

			:global(.y) {
				color: red;
			}
		}
	}
</style>
