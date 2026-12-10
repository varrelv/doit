import { useEffect, type ReactNode } from 'react';
import { Icon } from '@doit/ui/icons';

/** The one bottom sheet every detail, add and settings view uses. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-body">
        <div style={{ width: 38, height: 5, borderRadius: 9, background: 'var(--line)', margin: '0 auto 10px' }} />
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="display" style={{ fontSize: 22, fontWeight: 500, flex: 1, margin: 0 }}>{title}</h2>
          <button className="icon-btn" aria-label="Close" autoFocus onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
        </div>
      </div>
    </div>
  );
}
