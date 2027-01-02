import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-bindable-write-in-effect.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-bindable-write-in-effect',
	rule as any,
	loadTestCases('no-bindable-write-in-effect')
);
