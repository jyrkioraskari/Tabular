import { DataFactory, Parser, Writer } from 'n3';

/** Give a generated form root a stable IRI before rebuilding the SHACL form. */
export function preserveMetadataValues(rdf, subject) {
  if (!rdf || !subject?.startsWith('_:')) return { rdf, subject };

  const blankId = subject.slice(2);
  const quads = new Parser({ blankNodePrefix: '' }).parse(rdf);
  if (!quads.some((item) => item.subject.termType === 'BlankNode' && item.subject.value === blankId)) {
    return { rdf, subject };
  }

  const subjectIri = `urn:tabular:metadata:${encodeURIComponent(blankId)}`;
  const namedSubject = DataFactory.namedNode(subjectIri);
  const replaceRoot = (term) => term.termType === 'BlankNode' && term.value === blankId
    ? namedSubject
    : term;
  const preservedQuads = quads.map((item) => DataFactory.quad(
    replaceRoot(item.subject),
    item.predicate,
    replaceRoot(item.object),
    replaceRoot(item.graph),
  ));

  return {
    rdf: new Writer().quadsToString(preservedQuads),
    subject: subjectIri,
  };
}
