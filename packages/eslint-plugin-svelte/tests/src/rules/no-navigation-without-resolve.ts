import { RuleTester } from '../../utils/eslint-compat';
import rule from '../../../src/rules/no-navigation-without-resolve';
import { loadTestCases } from '../../utils/utils';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-navigation-without-resolve',
	rule as any,
	loadTestCases('no-navigation-without-resolve')
);

// The rule can verify each way to call `resolve()` and `asset()` in these fixtures.
const { valid } = loadTestCases('no-navigation-without-resolve', {
	filter: (filename) => /[/\\]valid[/\\][^/\\]*-(?:resolve|asset)[-\d][^/\\]*$/u.test(filename)
});
tester.run('no-navigation-without-resolve with strict', rule as any, {
	valid: valid.map((testCase) => ({ ...testCase, options: [{ strict: true }] })),
	invalid: []
});
