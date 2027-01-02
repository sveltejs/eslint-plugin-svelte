import assert from 'assert';
import { describe, it } from 'node:test';
import path from 'path';
import { fileURLToPath } from 'url';
import { RuleTester } from '../utils/eslint-compat.js';
import { loadTestCases } from '../utils/utils.js';
import rule from '../../src/rules/no-at-html-tags.js';

describe('Fixture test names', () => {
	it('shows relative fixture paths in RuleTester test titles', () => {
		const cases = loadTestCases('no-at-html-tags');
		const names: string[] = [];
		const originalDescribe = RuleTester.describe;
		const originalIt = RuleTester.it;
		try {
			RuleTester.describe = (_name, callback) => callback();
			RuleTester.it = (name) => {
				names.push(name);
			};
			new RuleTester().run('no-at-html-tags', rule as any, cases);
		} finally {
			RuleTester.describe = originalDescribe;
			RuleTester.it = originalIt;
		}
		const fixtureRoot = new URL('../fixtures/rules/', import.meta.url);
		const expected = [...cases.valid, ...cases.invalid].map((test) =>
			path.relative(fileURLToPath(fixtureRoot), test.filename!)
		);
		assert.deepStrictEqual(names, expected);
	});
});

describe('Focused fixtures', () => {
	/** Load one plain valid case and one plain invalid case, plus the given focused cases */
	function load({ valid = false, invalid = false }: { valid?: boolean; invalid?: boolean }) {
		const code = '{@html a}';
		const errors = [{ messageId: 'unexpected' }];
		const cases = loadTestCases('no-at-html-tags', {
			additionals: {
				valid: [{ code: 'plain valid' }, ...(valid ? [{ code: 'focused valid', only: true }] : [])],
				invalid: [
					{ code, name: 'plain invalid', errors },
					...(invalid ? [{ code, name: 'focused invalid', errors, only: true }] : [])
				]
			}
		});
		for (const test of [...cases.valid, ...cases.invalid]) {
			assert.ok(!test.only, '`only` should be cleared');
		}
		return {
			valid: cases.valid.map((test) => test.code),
			invalid: cases.invalid.map((test) => test.name)
		};
	}

	it('keeps every case when nothing is focused', () => {
		const { valid, invalid } = load({});
		assert.ok(valid.length > 1 && valid.includes('plain valid'));
		assert.ok(invalid.length > 1 && invalid.includes('plain invalid'));
	});

	it('keeps only the focused valid case', () => {
		assert.deepStrictEqual(load({ valid: true }), { valid: ['focused valid'], invalid: [] });
	});

	it('keeps only the focused invalid case', () => {
		assert.deepStrictEqual(load({ invalid: true }), { valid: [], invalid: ['focused invalid'] });
	});

	it('keeps the focused cases of both kinds', () => {
		assert.deepStrictEqual(load({ valid: true, invalid: true }), {
			valid: ['focused valid'],
			invalid: ['focused invalid']
		});
	});
});
