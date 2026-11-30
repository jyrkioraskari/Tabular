import assert from 'node:assert/strict';
import test from 'node:test';
import { Parser } from 'n3';
import { preserveMetadataValues } from '../src/services/metadataLanguageRdf.js';

test('a blank metadata form root keeps its values when made stable for a language change', () => {
  const rdf = `@prefix ex: <https://example.org/> .
_:form ex:name "Test"@en; ex:detail _:detail .
_:detail ex:note "Nested value" .`;
  const result = preserveMetadataValues(rdf, '_:form');
  const quads = new Parser({ blankNodePrefix: '' }).parse(result.rdf);

  assert.equal(result.subject, 'urn:tabular:metadata:form');
  assert.ok(quads.some((item) => item.subject.value === result.subject &&
    item.predicate.value === 'https://example.org/name' &&
    item.object.value === 'Test' && item.object.language === 'en'));
  assert.ok(quads.some((item) => item.subject.value === result.subject &&
    item.object.termType === 'BlankNode' && item.object.value === 'detail'));
  assert.ok(quads.some((item) => item.subject.termType === 'BlankNode' &&
    item.subject.value === 'detail' && item.object.value === 'Nested value'));
});

test('an existing metadata IRI is unchanged', () => {
  const rdf = '<https://example.org/dataset> <https://example.org/name> "Test"@en .';
  assert.deepEqual(preserveMetadataValues(rdf, 'https://example.org/dataset'), {
    rdf,
    subject: 'https://example.org/dataset',
  });
});
