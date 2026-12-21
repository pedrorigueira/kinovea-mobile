// Testes da senha do avaliador (rode com: npm test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkPassword, passwordHash, sha256 } from './password.js';

test('sha256 igual ao do Node, com textos curtos, longos e acentos', () => {
  for (const text of ['', 'abc', 'avaliação', 'x'.repeat(55), 'y'.repeat(64), 'z'.repeat(200)]) {
    assert.equal(sha256(text), createHash('sha256').update(text).digest('hex'));
  }
});

test('checkPassword aceita a senha certa e recusa a errada', () => {
  const hash = passwordHash('Uerj2026');
  assert.equal(checkPassword('Uerj2026', hash), true);
  assert.equal(checkPassword(' Uerj2026 ', hash), true); // espaço sem querer no começo ou fim
  assert.equal(checkPassword('uerj2026', hash), false);
});
