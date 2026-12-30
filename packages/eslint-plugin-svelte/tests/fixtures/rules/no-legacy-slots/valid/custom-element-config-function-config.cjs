module.exports = {
	languageOptions: {
		parserOptions: {
			svelteConfig: {
				compilerOptions: {
					customElement: ({ filename }) =>
						filename.endsWith('custom-element-config-function-input.svelte')
				}
			}
		}
	}
};
