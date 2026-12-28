const tools = [
  { name: 'Jet Bridge', icon: 'M3 7h11v6H3zM14 9l6-2v8l-6-2M6 13v6M11 13v6M4 19h9' },
  { name: 'Checklist', icon: 'M6 4h12v16H6zM9 9h6M9 13h6M9 17h3' },
  { name: 'Report', icon: 'M5 20V10M12 20V4M19 20v-7' },
  { name: 'Request', icon: 'M5 4h14v12H9l-4 4z' },
] as const;

/** A counter terminal with the station's own tools on it. Its slip prints while someone is signing in. */
export function CounterTerminal() {
  return (
    <div className="kit terminal">
      <div className="slip">
        <strong>HAS-STATION</strong>
        <span />
        <span />
        <i />
      </div>
      <div className="terminal-body">
        <ul>
          {tools.map(tool => (
            <li key={tool.name}>
              <svg viewBox="0 0 24 24">
                <path d={tool.icon} />
              </svg>
              {tool.name}
              <em />
            </li>
          ))}
        </ul>
        <div className="keys">
          {Array.from({ length: 9 }, (_, key) => (
            <b key={key} />
          ))}
        </div>
      </div>
    </div>
  );
}
