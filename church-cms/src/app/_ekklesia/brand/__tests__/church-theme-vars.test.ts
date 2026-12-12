import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveChurchThemeVars } from '../church-theme-vars.ts';

test('deriveChurchThemeVars returns empty without primary', () => {
  assert.deepEqual(
    deriveChurchThemeVars({ primaryColor: null, secondaryColor: '#171717' }),
    {},
  );
});

test('deriveChurchThemeVars maps primary to gold family', () => {
  const vars = deriveChurchThemeVars({ primaryColor: '#DCC47B' });
  assert.equal(vars['--brand-gold'], '#DCC47B');
  assert.ok(vars['--brand-gold-ink']);
  assert.ok(vars['--brand-gold-soft']);
  assert.match(vars['--gradient-gold'] ?? '', /linear-gradient/);
});

test('deriveChurchThemeVars applies dark secondary to primary button tokens', () => {
  const vars = deriveChurchThemeVars({
    primaryColor: '#DCC47B',
    secondaryColor: '#1B3A4B',
  });
  assert.equal(vars['--primary'], '#1B3A4B');
  assert.equal(vars['--primary-foreground'], '#ffffff');
});

test('deriveChurchThemeVars ignores light secondary', () => {
  const vars = deriveChurchThemeVars({
    primaryColor: '#DCC47B',
    secondaryColor: '#F8F1DF',
  });
  assert.equal(vars['--primary'], undefined);
});