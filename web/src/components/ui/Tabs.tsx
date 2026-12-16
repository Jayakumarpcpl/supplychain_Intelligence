export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
}

export function Tabs({ tabs, value, onChange, label = 'Tabs' }: TabsProps) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-2 border-b border-slate-200">
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`-mb-px border-b-2 px-2 py-2 text-sm font-medium ${selected ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
          >
            {tab.label}
            {tab.count !== undefined && <span className="ml-2 rounded bg-slate-100 px-1.5 text-xs text-slate-600">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
