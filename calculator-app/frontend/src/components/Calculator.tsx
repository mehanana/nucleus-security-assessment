import React, { useMemo, useState } from 'react';

type Token = {
  display: string;
  expr: string;
};

interface CalculatorProps {
  onCalculationComplete?: () => void;
  colorblindMode?: boolean;
}

const buildDisplay = (tokens: Token[]): string =>
  tokens.length === 0 ? '0' : tokens.map((t) => t.display).join('');

const buildExpression = (tokens: Token[]): string =>
  tokens.map((t) => t.expr).join('') || '0';

const Calculator: React.FC<CalculatorProps> = ({ onCalculationComplete, colorblindMode }) => {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const display = useMemo(() => buildDisplay(tokens), [tokens]);
  const expression = useMemo(() => buildExpression(tokens), [tokens]);

  const replaceWithResultTokens = (value: number) => {
    const asString = String(value);
    const newTokens: Token[] = asString.split('').map((ch) => ({
      display: ch,
      expr: ch,
    }));
    setTokens(newTokens);
  };

  const clearAll = () => {
    setTokens([]);
    setError(null);
  };

  const handleBackspace = () => {
    if (tokens.length === 0) {
      return;
    }
    setTokens((prev) => prev.slice(0, prev.length - 1));
    setError(null);
  };

  const appendToken = (displayChar: string, exprChar?: string) => {
    setTokens((prev) => {
      const currentDisplay = buildDisplay(prev);
      if (currentDisplay === '0' && /[0-9.]/.test(displayChar)) {
        return [{ display: displayChar, expr: exprChar ?? displayChar }];
      }
      return [...prev, { display: displayChar, expr: exprChar ?? displayChar }];
    });
    setError(null);
  };

  const submitExpression = async (expr: string) => {
    if (!expr || expr.trim().length === 0) {
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await fetch('http://localhost:3001/calculator/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expression: expr }),
      });

      if (!res.ok) {
        let message = 'Calculation failed';
        try {
          const data = await res.json();
          if (data?.message) {
            message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
          }
        } catch {
          // ignore JSON parse errors
        }
        setError(message);
        return;
      }

      const data = (await res.json()) as { result: number };
      replaceWithResultTokens(data.result);
      onCalculationComplete?.();
    } catch {
      setError('Unable to reach calculator service');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEquals = () => {
    submitExpression(expression);
  };

  const handleSqrt = () => {
    const expr = expression.trim();
    if (!expr) {
      return;
    }
    const wrapped = `sqrt(${expr})`;
    submitExpression(wrapped);
  };

  const digitButtons = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.'];

  const isCb = Boolean(colorblindMode);

  const cardClass = isCb
    ? 'bg-white text-[#1F2933]'
    : 'bg-[#3D3270] text-[#EDE8D8]';

  const displayClass = isCb
    ? 'bg-[#E5E7EB] border border-[#CBD2D9] text-[#102A43]'
    : 'bg-[#3D3270] border border-[#EDE8D8]/20 text-[#EDE8D8]';

  const clearBackBg = isCb ? 'bg-[#E0F2FE] hover:bg-[#BFD9F5] text-[#102A43]' : 'bg-[#A8C4B8] hover:bg-[#95b5a9] text-[#3D3270]';
  const digitBg = isCb ? 'bg-[#E5E7EB] hover:bg-[#D2D6DD] text-[#102A43]' : 'bg-[#A8B8D0] hover:bg-[#97aac5] text-[#3D3270]';
  const basicOpBg = isCb ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white' : 'bg-[#9B8AB4] hover:bg-[#8a78a5] text-[#EDE8D8]';
  const specialOpBg = isCb ? 'bg-[#059669] hover:bg-[#047857] text-white' : 'bg-[#9B8AB4] hover:bg-[#8a78a5] text-[#EDE8D8]';
  const equalsBg = isCb ? 'bg-[#F97316] hover:bg-[#EA580C] text-white' : 'bg-[#7B4F9E] hover:bg-[#6c448c] text-[#EDE8D8]';

  return (
    <div className={`${cardClass} rounded-2xl shadow-xl p-4 md:p-6 flex flex-col gap-4`}>
      <div className={`rounded-xl px-4 py-3 min-h-[4rem] flex items-center justify-end ${displayClass}`}>
        <span className="text-2xl font-mono text-right break-all">
          {display}
        </span>
      </div>

      {error && (
        <div className="text-sm text-red-700 bg-red-100 border border-red-300 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        {/* Action row */}
        <button
          type="button"
          className={`col-span-2 h-12 rounded-xl text-sm font-medium ${clearBackBg}`}
          onClick={clearAll}
          disabled={isSubmitting}
        >
          C
        </button>
        <button
          type="button"
          className={`h-12 rounded-xl text-sm font-medium ${clearBackBg}`}
          onClick={handleBackspace}
          disabled={isSubmitting}
        >
          ⌫
        </button>
        <button
          type="button"
          className={`h-12 rounded-xl text-lg font-semibold ${specialOpBg}`}
          onClick={handleSqrt}
          disabled={isSubmitting}
        >
          √
        </button>

        {/* Digits and operators */}
        <div className="col-span-3 grid grid-cols-3 gap-2 mt-2">
          {digitButtons.map((label) => (
            <button
              key={label}
              type="button"
              className={`h-12 rounded-xl text-lg font-semibold ${digitBg}`}
              onClick={() => appendToken(label)}
              disabled={isSubmitting}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className={`col-span-3 h-12 rounded-xl text-lg font-semibold ${equalsBg}`}
            onClick={handleEquals}
            disabled={isSubmitting}
          >
            =
          </button>
        </div>

        <div className="flex flex-col gap-2 mt-2">
          <button
            type="button"
            className={`h-12 rounded-xl text-lg font-semibold ${basicOpBg}`}
            onClick={() => appendToken('+')}
            disabled={isSubmitting}
          >
            +
          </button>
          <button
            type="button"
            className={`h-12 rounded-xl text-lg font-semibold ${basicOpBg}`}
            onClick={() => appendToken('-')}
            disabled={isSubmitting}
          >
            -
          </button>
          <button
            type="button"
            className={`h-12 rounded-xl text-lg font-semibold ${basicOpBg}`}
            onClick={() => appendToken('×', '*')}
            disabled={isSubmitting}
          >
            ×
          </button>
          <button
            type="button"
            className={`h-12 rounded-xl text-lg font-semibold ${basicOpBg}`}
            onClick={() => appendToken('÷', '/')}
            disabled={isSubmitting}
          >
            ÷
          </button>
          <button
            type="button"
            className={`h-12 rounded-xl text-lg font-semibold ${specialOpBg}`}
            onClick={() => appendToken('xʸ', '^')}
            disabled={isSubmitting}
          >
            xʸ
          </button>
        </div>
      </div>
    </div>
  );
};

export default Calculator;

