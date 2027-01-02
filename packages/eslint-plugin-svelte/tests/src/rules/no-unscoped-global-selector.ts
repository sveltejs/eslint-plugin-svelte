import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-unscoped-global-selector.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-unscoped-global-selector',
	rule as any,
	loadTestCases('no-unscoped-global-selector')
);
