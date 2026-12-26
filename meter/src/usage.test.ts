import {expect,test} from 'vitest';
import {usage} from './usage.js';

test('accepts decimal readings',()=>expect(usage('10.5',12)).toBe(1.5));
test('keeps zero usage',()=>expect(usage(7,'7')).toBe(0));
test('rejects missing readings',()=>expect(()=>usage(' ',4)).toThrow('Invalid meter reading'));
test('rejects a decreasing meter',()=>expect(()=>usage(9,7)).toThrow('Reading decreased'));
