export function ChunkTable({ chunks }) {
  return (
    <div className="table-panel">
      <div className="section-title">
        <h2>Chunk estimates</h2>
      </div>
      <table>
        <thead>
          <tr>
            <th>Window</th>
            <th>HR</th>
            <th>RR</th>
            <th>Confidence</th>
            <th>Samples</th>
          </tr>
        </thead>
        <tbody>
          {chunks.length ? (
            chunks.map((chunk) => (
              <tr key={`${chunk.startSec}-${chunk.endSec}`}>
                <td>
                  {chunk.startSec}s-{chunk.endSec}s
                </td>
                <td>{format(chunk.hr)}</td>
                <td>{format(chunk.rr)}</td>
                <td>{format(chunk.confidence)}</td>
                <td>{chunk.samples}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="5" className="empty-cell">
                Waiting for the first 5-second window.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function format(value) {
  return Number.isFinite(value) ? value : "--";
}
