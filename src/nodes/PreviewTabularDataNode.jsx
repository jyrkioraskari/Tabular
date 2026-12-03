/**
 * Read-only node that displays a small preview of the connected tabular file.
 * App.jsx provides headers and rows after parsing the loaded workbook.
 */
import spreadsheetIcon from '../assets/matt-icons_text-x-office-generic-spreadsheet.svg';
import NodeInfoButton from './NodeInfoButton';

export default function PreviewTabularDataNode({ data, selected }) {
  const german = data.language === 'de';
  const headers = Array.isArray(data.headers) ? data.headers : [];
  const rows = Array.isArray(data.rows) ? data.rows : [];
  const hasData = headers.length > 0;

  return (
    <div className={`preview-tabular-data-node${selected ? ' selected' : ''}`}>
      <div className="preview-tabular-data-node__header">
        <img src={spreadsheetIcon} alt="" className="preview-tabular-data-node__icon" />
        <p className="preview-tabular-data-node__title">{data.label}</p>
      </div>

      {hasData ? (
        <div className="preview-tabular-data-node__table-wrap">
          <table className="preview-tabular-data-node__table">
            <thead>
              <tr>
                {headers.map((header, index) => (
                  <th key={`${header}-${index}`}>{header || `${german ? 'Spalte' : 'Column'} ${index + 1}`}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={`row-${rowIndex}`}>
                  {headers.map((_, columnIndex) => (
                    <td key={`row-${rowIndex}-column-${columnIndex}`}>{row[columnIndex] ?? ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="preview-tabular-data-node__empty">{german ? 'Keine Tabellendaten geladen' : 'No tabular data loaded'}</p>
      )}

      <NodeInfoButton nodeType="previewTabular" language={data.language} />
    </div>
  );
}
