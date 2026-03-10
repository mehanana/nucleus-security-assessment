import React, { useState } from 'react';
import Calculator from './components/Calculator';
import History from './components/History';

const App: React.FC = () => {
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [colorblindMode, setColorblindMode] = useState(false);

  const handleCalculationComplete = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const appBgClass = colorblindMode ? 'bg-[#F5F5F5] text-[#1F2933]' : 'bg-[#7B9BAF] text-[#3D3270]';

  return (
    <div className={`min-h-screen ${appBgClass} flex items-center justify-center`}>
      <div className="w-full max-w-5xl px-4 py-8 md:px-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
          <h1 className="text-3xl md:text-4xl font-semibold text-center md:text-left">
            Calculator
          </h1>
          <button
            type="button"
            className="self-center md:self-auto px-4 py-2 rounded-full text-sm font-medium border border-black/10 bg-white/70 hover:bg-white shadow-sm"
            onClick={() => setColorblindMode((prev) => !prev)}
          >
            {colorblindMode ? 'Use default colors' : 'Use colorblind-friendly colors'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <Calculator
            onCalculationComplete={handleCalculationComplete}
            colorblindMode={colorblindMode}
          />
          <History refreshTrigger={refreshTrigger} colorblindMode={colorblindMode} />
        </div>
      </div>
    </div>
  );
};

export default App;

