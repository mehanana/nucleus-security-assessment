import React, { useEffect, useState } from 'react';

interface Calculation {
  id: number;
  expression: string;
  result: number;
  createdAt: string;
}

interface HistoryProps {
  refreshTrigger: number;
  colorblindMode?: boolean;
}

const History: React.FC<HistoryProps> = ({ refreshTrigger, colorblindMode }) => {
  const [items, setItems] = useState<Calculation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch('http://localhost:3001/calculator/history');
        if (!res.ok) {
          throw new Error('Failed to load history');
        }

        const data = (await res.json()) as Calculation[];
        setItems(data);
      } catch (err) {
        setError((err as Error).message ?? 'Failed to load history');
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [refreshTrigger]);

  const isCb = Boolean(colorblindMode);

  const cardClass = isCb
    ? 'bg-white text-[#1F2933]'
    : 'bg-[#3D3270] text-[#EDE8D8]';

  const panelClass = isCb
    ? 'bg-[#F9FAFB] border border-[#CBD2D9]'
    : 'bg-[#3D3270] border border-[#EDE8D8]/20';

  const expressionColor = isCb ? 'text-[#102A43]' : 'text-[#EDE8D8]';
  const resultColor = isCb ? 'text-[#0369A1]' : 'text-[#A8C4B8]';

  return (
    <div className={`${cardClass} rounded-2xl shadow-xl p-4 md:p-6 flex flex-col h-full`}>
      <h2 className="text-lg font-semibold mb-3">History</h2>
      <div className={`flex-1 rounded-xl p-3 text-sm max-h-80 overflow-y-auto ${panelClass}`}>
        {loading && <div>Loading history…</div>}
        {!loading && error && (
          <div className="text-red-200">
            {error}
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className="opacity-80">
            No calculations yet. Your past calculations will appear here.
          </div>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="space-y-1">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex justify-between gap-2 border-b border-black/5 last:border-b-0 py-1"
              >
                <span className={`font-mono break-all ${expressionColor}`}>
                  {item.expression}
                </span>
                <span className={`font-mono whitespace-nowrap ${resultColor}`}>
                  = {item.result}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default History;

