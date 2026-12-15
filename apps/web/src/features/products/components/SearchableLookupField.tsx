import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Input } from '@/shared/components/ui/primitives';
import { cn } from '@/shared/lib/utils';

export interface SearchableLookupItem {
  id: string;
  label: string;
  searchText: string;
}

interface SearchableLookupFieldProps {
  id: string;
  label: string;
  placeholder: string;
  items: readonly SearchableLookupItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  error?: string;
}

export function SearchableLookupField({
  id,
  label,
  placeholder,
  items,
  selectedId,
  onSelect,
  error,
}: SearchableLookupFieldProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const [query, setQuery] = useState(selectedItem?.label ?? '');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setQuery(selectedItem?.label ?? '');
  }, [selectedItem]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery(selectedItem?.label ?? '');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, selectedItem]);

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || trimmed === selectedItem?.label.toLowerCase()) {
      return items;
    }
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(trimmed) ||
        item.searchText.toLowerCase().includes(trimmed),
    );
  }, [items, query, selectedItem]);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-ink">
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          aria-hidden="true"
        />
        <Input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery(selectedItem?.label ?? '');
            } else if (e.key === 'Enter' && open && filteredItems.length > 0) {
              e.preventDefault();
              const first = filteredItems[0]!;
              onSelect(first.id);
              setQuery(first.label);
              setOpen(false);
            }
          }}
          className={cn('pl-9 pr-9', error && 'border-danger-border')}
        />
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
          aria-hidden="true"
        />
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${label} options`}
          className="rdx-scroll absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border-subtle bg-surface p-1 shadow-lg"
        >
          {filteredItems.length === 0 ? (
            <p className="px-3 py-2 text-xs text-ink-subtle">No matching records found.</p>
          ) : (
            filteredItems.map((item) => {
              const isSelected = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => {
                    onSelect(item.id);
                    setQuery(item.label);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex min-h-[40px] w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors',
                    isSelected
                      ? 'bg-primary-soft text-primary font-semibold'
                      : 'text-ink hover:bg-surface-subtle',
                  )}
                >
                  {item.label}
                </button>
              );
            })
          )}
        </div>
      )}

      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
