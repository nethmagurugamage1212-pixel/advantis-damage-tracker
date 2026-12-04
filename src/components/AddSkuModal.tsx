import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PackagePlus, X } from 'lucide-react';
import type { SkuItem } from '../types/damage';

interface AddSkuModalProps {
  initialCode?: string;
  onClose: () => void;
  onSaveSku: (sku: SkuItem) => Promise<void>;
}

const QUICK_UOMS = ['EA', 'PCS', 'CTN', 'PK', 'BOT'] as const;

export function AddSkuModal({
  initialCode = '',
  onClose,
  onSaveSku,
}: AddSkuModalProps) {
  const [code, setCode] = useState(initialCode.trim());
  const [description, setDescription] = useState('');
  const [uom, setUom] = useState('');
  const [prodClass, setProdClass] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const cleanCode = code.trim();
    const cleanDesc = description.trim();
    const cleanUom = uom.trim().toUpperCase();
    const cleanProdClass = prodClass.trim();

    if (!cleanCode) {
      setError('Please enter a SKU Code.');
      return;
    }
    if (!cleanDesc) {
      setError('Please enter an Item Name / Description.');
      return;
    }

    setSaving(true);
    try {
      await onSaveSku({
        code: cleanCode,
        description: cleanDesc,
        uom: cleanUom || undefined,
        smallestUom: cleanUom || undefined,
        prodClass: cleanProdClass || undefined,
        source: 'manual',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save SKU.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sku-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: '500px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2
              id="add-sku-modal-title"
              className="section-title"
              style={{ fontSize: '1.12rem' }}
            >
              <PackagePlus size={20} color="#38bdf8" />
              <span>Add New SKU</span>
            </h2>
            <p className="section-desc">
              Saves locally right away (works offline) and syncs to central SKU_Master
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '40px', padding: '6px 10px' }}
            onClick={onClose}
            disabled={saving}
            aria-label="Close Add New SKU dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div>
            <label className="field-label" htmlFor="new-sku-code">
              <span>SKU Code *</span>
              <span className="field-hint">Leading zeros &amp; symbols preserved</span>
            </label>
            <input
              id="new-sku-code"
              type="text"
              className="field-input mono"
              placeholder="e.g. 06:1213:01 or (LS-711)LS-4-6"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              autoComplete="off"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="new-sku-desc">
              <span>Item Name / Description *</span>
            </label>
            <input
              id="new-sku-desc"
              type="text"
              className="field-input"
              placeholder="Enter item name or description"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError(null);
              }}
              required
            />
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="new-sku-uom">
                <span>UOM (Smallest UOM)</span>
              </label>
              <input
                id="new-sku-uom"
                type="text"
                className="field-input mono"
                placeholder="e.g. EA, PCS, CTN"
                value={uom}
                onChange={(e) => setUom(e.target.value.toUpperCase())}
              />
              <div className="chip-row" style={{ marginTop: '8px', marginBottom: 0 }}>
                {QUICK_UOMS.map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    className={`chip-btn ${uom === unit ? 'active' : ''}`}
                    style={{ minHeight: '34px', padding: '4px 10px', fontSize: '0.74rem' }}
                    onClick={() => setUom(unit)}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label" htmlFor="new-sku-class">
                <span>Product Class</span>
              </label>
              <input
                id="new-sku-class"
                type="text"
                className="field-input mono"
                placeholder="e.g. AUL, XAL (optional)"
                value={prodClass}
                onChange={(e) => setProdClass(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="form-error-banner">
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
              aria-busy={saving}
            >
              {saving ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 0.85s linear infinite' }} />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={16} />
                  <span>Save SKU</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
