import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';

type TreatmentSelectProps = {
  value: string;
  options: string[];
  onChange: (value: string) => void;
};

export function TreatmentSelect({ value, options, onChange }: TreatmentSelectProps) {
  const choices = ['', ...options];
  const selectedIndex = Math.max(0, choices.indexOf(value));
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef({ text: '', time: 0 });

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = rootRef.current?.querySelector<HTMLElement>('[role="listbox"]');
    const option = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !option) return;
    // Scroll only the options, never the page or another ancestor.
    const top = option.offsetTop - list.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [open, activeIndex]);

  const choose = (index: number) => {
    onChange(choices[index]);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false);
      if (event.key === 'Escape' && open) event.preventDefault();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(activeIndex);
      else { setActiveIndex(selectedIndex); setOpen(true); }
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      setOpen(true);
      const current = open ? activeIndex : selectedIndex;
      setActiveIndex(event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const text = (now - searchRef.current.time < 700 ? searchRef.current.text : '') + event.key.toLowerCase();
      searchRef.current = { text, time: now };
      const match = choices.findIndex((choice) => choice.toLowerCase().startsWith(text));
      if (match >= 0) { event.preventDefault(); setActiveIndex(match); setOpen(true); }
    }
  };

  return (
    <div className="treatment-select" ref={rootRef} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <input type="hidden" name="treatment" value={value} />
      <button type="button" className="treatment-select__trigger" role="combobox" aria-labelledby="quote-treatment-label" aria-expanded={open} aria-haspopup="listbox" aria-controls="quote-treatment-options" aria-activedescendant={open ? `quote-treatment-option-${activeIndex}` : undefined} onKeyDown={handleKeyDown} onClick={() => { setActiveIndex(selectedIndex); setOpen(!open); }}>
        <span>{value || 'Select a treatment'}</span><ChevronDown size={17} aria-hidden="true" />
      </button>
      {open && <div id="quote-treatment-options" className="treatment-select__options" role="listbox" aria-labelledby="quote-treatment-label">
        {choices.map((choice, index) => <div key={choice} id={`quote-treatment-option-${index}`} className="treatment-select__option" role="option" aria-selected={value === choice} data-active={activeIndex === index} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(index)}>
          <span>{choice || 'Select a treatment'}</span>{value === choice && <Check size={16} aria-hidden="true" />}
        </div>)}
      </div>}
    </div>
  );
}
