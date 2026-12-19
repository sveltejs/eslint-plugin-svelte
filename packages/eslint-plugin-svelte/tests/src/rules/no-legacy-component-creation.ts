import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-legacy-component-creation.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-legacy-component-creation',
	rule as any,
	loadTestCases('no-legacy-component-creation')
);
