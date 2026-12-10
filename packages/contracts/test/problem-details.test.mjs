import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  problemDetailsMediaType,
  problemDetailsSchema,
} from '@culturadev/contracts';

test('uses the Problem Details media type and defaults the type to about:blank', () => {
  assert.equal(problemDetailsMediaType, 'application/problem+json');
  assert.deepEqual(
    problemDetailsSchema.parse({ title: 'Not Found', status: 404 }),
    {
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
    },
  );
});

test('accepts references, field errors and additional extensions', () => {
  const error = {
    type: 'https://api.example.invalid/problems/validation',
    title: 'Dados inválidos',
    status: 422,
    detail: 'Confira os campos.',
    instance: '/requests/import%20test#step-1',
    errors: [
      {
        path: 'page',
        code: 'too_small',
        message: 'Use valor maior ou igual a 1.',
      },
    ],
    traceId: 'fixture-id',
  };
  assert.deepEqual(problemDetailsSchema.parse(error), error);
  assert.equal(
    problemDetailsSchema.parse({ ...error, type: 'urn:example:problem' }).type,
    'urn:example:problem',
  );
});

test('rejects invalid HTTP statuses, URI references and field errors', () => {
  const base = { title: 'Invalid', status: 400 };
  for (const fields of [
    { status: 399 },
    { status: 600 },
    { status: '400' },
    { status: 400.5 },
    { title: '' },
    { type: 'invalid type' },
    { type: 'https://[broken]' },
    { instance: '/requests/bad%zz' },
    { errors: [{ path: 'page', code: '', message: 'Invalid' }] },
  ]) {
    assert.equal(
      problemDetailsSchema.safeParse({ ...base, ...fields }).success,
      false,
    );
  }
});
