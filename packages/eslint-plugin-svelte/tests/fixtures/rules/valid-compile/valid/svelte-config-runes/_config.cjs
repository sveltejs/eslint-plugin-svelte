module.exports = {
	languageOptions: {
		parserOptions: {
			svelteConfig: {
				warningFilter: (warning) => warning.code !== 'legacy_mode_deprecated',
				compilerOptions: {
					runes: true
				}
			}
		}
	}
};
