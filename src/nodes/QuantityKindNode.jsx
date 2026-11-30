/**
 * Node for browsing and selecting QUDT quantity kinds. The selected quantity
 * kind is propagated to connected UnitNode instances as a unit filter.
 */
import { useCallback, useEffect, useState } from 'react';
import { queryQuantityKinds } from '../services/qudtService';
import qudtAvatar from '../assets/qudt-avatar.jpg';
import NodeInfoButton from './NodeInfoButton';

function capitalizeInitial(value) {
  if (!value) {
    return value;
  }

  return value[0].toLocaleUpperCase() + value.slice(1);
}

export default function QuantityKindNode({ id, data, selected, onQuantityKindSelect }) {
  const [quantityKinds, setQuantityKinds] = useState([]);
  const language = data.language ?? 'en';
  const german = language === 'de';
  const [filterText, setFilterText] = useState('');
  const [status, setStatus] = useState('Loading quantity kinds...');
  const [error, setError] = useState('');
  const normalizedFilterText = filterText.trim().toLocaleLowerCase();
  const visibleQuantityKinds = quantityKinds.filter((quantityKind) => {
    if (quantityKind.labelLanguage !== language) {
      return false;
    }

    if (!normalizedFilterText) {
      return true;
    }

    return quantityKind.label.toLocaleLowerCase().includes(normalizedFilterText);
  });
  const selectedQuantityKindKey = data.selectedQuantityKind?.qk || '';

  const selectQuantityKind = useCallback(
    (quantityKind) => {
      onQuantityKindSelect?.(id, quantityKind);
    },
    [id, onQuantityKindSelect],
  );

  useEffect(() => {
    const abortController = new AbortController();

    setStatus(german ? 'Größenarten werden geladen…' : 'Loading quantity kinds...');
    setError('');

    queryQuantityKinds({
      limit: data.limit,
      offset: data.offset ?? 0,
      signal: abortController.signal,
    })
      .then((rows) => {
        setQuantityKinds(rows);
        setStatus(
          german
            ? `${rows.length} ${rows.length === 1 ? 'Größenart geladen.' : 'Größenarten geladen.'}`
            : rows.length === 1 ? '1 quantity kind loaded.' : `${rows.length} quantity kinds loaded.`,
        );
      })
      .catch((loadError) => {
        if (loadError?.name === 'AbortError') {
          return;
        }

        setQuantityKinds([]);
        setError(loadError?.message || (german ? 'Größenarten konnten nicht geladen werden.' : 'Unable to load quantity kinds.'));
        setStatus('');
      });

    return () => {
      abortController.abort();
    };
  }, [data.limit, data.offset, german]);

  return (
    <div className={`quantity-kind-node${selected ? ' selected' : ''}`}>
      <div className="quantity-kind-node__header">
        <img src={qudtAvatar} alt="" className="quantity-kind-node__icon" />
        <p className="quantity-kind-node__title">{data.label}</p>
      </div>

      <input
        id={`quantity-kind-filter-${id}`}
        type="search"
        className="quantity-kind-node__filter-input nodrag"
        value={filterText}
        onChange={(event) => setFilterText(event.target.value)}
        aria-label={german ? 'Größenarten filtern' : 'Filter quantity kinds'}
        placeholder={german ? 'Zum Filtern tippen' : 'Type to filter'}
      />

      {status ? <p className="quantity-kind-node__status">{status}</p> : null}
      {data.selectedQuantityKind ? (
        <p className="quantity-kind-node__status">
          {german ? 'Ausgewählt:' : 'Selected:'} {capitalizeInitial(data.selectedQuantityKind.label)}
        </p>
      ) : null}
      {error ? <p className="quantity-kind-node__error">{error}</p> : null}

      <div className="quantity-kind-node__results nowheel">
        {visibleQuantityKinds.length > 0 ? (
          <ul>
            {visibleQuantityKinds.map((quantityKind, index) => (
              <li key={`${quantityKind.qk}-${quantityKind.labelLanguage || index}`}>
                <button
                  type="button"
                  className={`quantity-kind-node__item-button nodrag${
                    quantityKind.qk === selectedQuantityKindKey ? ' selected' : ''
                  }`}
                  onClick={() => selectQuantityKind(quantityKind)}
                >
                  {capitalizeInitial(quantityKind.label) || (german ? 'Unbenannte Größenart' : 'Unnamed quantity kind')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{german ? 'Keine Größenarten für diese Sprache vorhanden.' : 'No quantity kinds listed for this language.'}</p>
        )}
      </div>

      <NodeInfoButton nodeType="quantityKind" language={data.language} />
    </div>
  );
}
