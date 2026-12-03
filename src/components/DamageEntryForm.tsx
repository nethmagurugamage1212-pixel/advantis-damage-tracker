import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  CloudOff,
  CopyPlus,
  Factory,
  Loader2,
  Minus,
  Plus,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { LastEntryTemplate } from '../services/storage';
import type { DamageRecord, IssueType, SkuItem } from '../types/damage';
import { getColomboToday } from '../utils/date';

interface DamageEntryFormProps {
  skuMaster: SkuItem[];
  supervisors: string[];
  initialSupervisor: string;
  lastEntryTemplate: LastEntryTemplate | null;
  pendingCount: number;
  isSubmitting: boolean;
  onSubmitRecord: (
    entry: Omit<DamageRecord, 'ID' | 'syncStatus' | 'createdAt' | 'Logged_At'>,
  ) => Promise<void>;
}

export function DamageEntryForm({
  skuMaster,
  supervisors,
  initialSupervisor,
  lastEntryTemplate,
  pendingCount,
  isSubmitting,
  onSubmitRecord,
}: DamageEntryFormProps) {
  const [date, setDate] = useState<string>(() => getColomboToday());
  const [itemCode, setItemCode] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [descriptionTouched, setDescriptionTouched] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [issueType, setIssueType] = useState<IssueType | ''>('');
  const [verifiedBy, setVerifiedBy] = useState(initialSupervisor);
  const [remarks, setRemarks] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [repeatedNotice, setRepeatedNotice] = useState(false);

  const skuMap = useMemo(() => {
    const map = new Map<string, SkuItem>();
    for (const item of skuMaster) {
      map.set(item.code.toUpperCase(), item);
    }
    return map;
  }, [skuMaster]);

  const filteredSuggestions = useMemo(() => {
    const q = itemCode.trim().toLowerCase();
    if (!q) return skuMaster.slice(0, 8);
    return skuMaster
      .filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [itemCode, skuMaster]);

  const handleCodeChange = (rawVal: string) => {
    const upper = rawVal.toUpperCase();
    setItemCode(upper);
    setShowSuggestions(true);
    setFormError(null);

    const exact = skuMap.get(upper.trim());
    if (exact) {
      setItemDescription(exact.description);
      setDescriptionTouched(false);
    } else if (!descriptionTouched) {
      setItemDescription('');
    }
  };

  const handleSelectSku = (sku: SkuItem) => {
    setItemCode(sku.code.toUpperCase());
    setItemDescription(sku.description);
    setDescriptionTouched(false);
    setShowSuggestions(false);
    setFormError(null);
  };

  const handleQuantityChange = (val: string) => {
    const parsed = parseInt(val, 10);
    if (Number.isNaN(parsed)) {
      setQuantity(1);
    } else {
      setQuantity(Math.max(1, parsed));
    }
  };

  const handleRepeatLastEntry = () => {
    if (!lastEntryTemplate) return;
    setItemCode(lastEntryTemplate.Item_Code);
    setItemDescription(lastEntryTemplate.Item_Description);
    setDescriptionTouched(false);
    setIssueType(lastEntryTemplate.Issue_Type);
    if (lastEntryTemplate.Verified_By) {
      setVerifiedBy(lastEntryTemplate.Verified_By);
    }
    setFormError(null);
    setShowSuggestions(false);
    setRepeatedNotice(true);
    window.setTimeout(() => setRepeatedNotice(false), 1800);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);

    const cleanCode = itemCode.trim().toUpperCase();
    const cleanSupervisor = verifiedBy.trim();

    if (!date) {
      setFormError('Please select a valid Date.');
      return;
    }
    if (!cleanCode) {
      setFormError('Item / SKU Code is required.');
      return;
    }
    if (!issueType) {
      setFormError(
        'Please select an Issue Type (Production Issue or Handling / Warehouse Issue).',
      );
      return;
    }
    if (!cleanSupervisor) {
      setFormError('Verified By (Supervisor Name) is required.');
      return;
    }

    await onSubmitRecord({
      Date: date,
      Item_Code: cleanCode,
      Item_Description: itemDescription.trim(),
      Quantity: Math.max(1, Number(quantity) || 1),
      Issue_Type: issueType,
      Verified_By: cleanSupervisor,
      Remarks: remarks.trim(),
    });

    // Reset item-specific fields while remembering supervisor & date for rapid floor entry
    setItemCode('');
    setItemDescription('');
    setDescriptionTouched(false);
    setQuantity(1);
    setIssueType('');
    setRemarks('');
    setShowSuggestions(false);
  };

  return (
    <section
      className="glass-card panel-card no-print"
      aria-label="Floor Supervisor Damage Entry"
    >
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="section-title">
            <ClipboardPlus size={20} color="#38bdf8" />
            <span>Floor Damage Entry</span>
          </h2>
          <p className="section-desc">
            Log damaged stock in real time • Asia/Colombo
          </p>
        </div>
        <span className="mono sku-count-pill">
          {skuMaster.length} SKU{skuMaster.length === 1 ? '' : 's'} ready
        </span>
      </div>

      {/* Smart Floor Actions: Duplicate Last Entry + Offline Vault Counter */}
      {(lastEntryTemplate || pendingCount > 0) && (
        <div className="smart-floor-bar">
          {lastEntryTemplate && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '44px', flex: '1 1 auto', fontSize: '0.82rem' }}
              onClick={handleRepeatLastEntry}
            >
              <CopyPlus size={16} color="#38bdf8" />
              <span>
                {repeatedNotice
                  ? `Loaded ${lastEntryTemplate.Item_Code}!`
                  : `Duplicate / Repeat Last (${lastEntryTemplate.Item_Code})`}
              </span>
            </button>
          )}

          {pendingCount > 0 && (
            <div className="offline-vault-pill" role="status">
              <CloudOff size={15} />
              <span>
                {pendingCount} Saved Offline — Will Auto-Sync
              </span>
            </div>
          )}
        </div>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-row-2">
          <div>
            <label className="field-label" htmlFor="entry-date">
              <span>Date (Asia/Colombo)</span>
            </label>
            <input
              id="entry-date"
              type="date"
              className="field-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="entry-qty">
              <span>Damaged Quantity</span>
              <span className="field-hint">Min 1</span>
            </label>
            <div className="qty-stepper">
              <button
                type="button"
                className="qty-btn"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
              >
                <Minus size={18} />
              </button>
              <input
                id="entry-qty"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                className="field-input qty-input"
                value={quantity}
                onChange={(e) => handleQuantityChange(e.target.value)}
              />
              <button
                type="button"
                className="qty-btn"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => q + 1)}
              >
                <Plus size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="autocomplete-wrap">
          <label className="field-label" htmlFor="entry-sku">
            <span>Item / SKU Code *</span>
            <span className="field-hint">Type or select</span>
          </label>
          <input
            id="entry-sku"
            type="text"
            className="field-input mono"
            placeholder="e.g. AM 549 89"
            value={itemCode}
            onChange={(e) => handleCodeChange(e.target.value)}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => {
              setTimeout(() => setShowSuggestions(false), 180);
            }}
            autoComplete="off"
            required
          />

          {showSuggestions && filteredSuggestions.length > 0 && (
            <div
              className="autocomplete-list"
              role="listbox"
              aria-label="SKU Suggestions"
            >
              {filteredSuggestions.map((sku) => (
                <button
                  key={sku.code}
                  type="button"
                  className="autocomplete-item"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectSku(sku);
                  }}
                >
                  <span
                    className="mono"
                    style={{
                      fontWeight: 700,
                      color: 'var(--accent-sky-text)',
                      fontSize: '0.86rem',
                    }}
                  >
                    {sku.code}
                  </span>
                  <span className="autocomplete-desc">{sku.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="field-label" htmlFor="entry-desc">
            <span>Item Description</span>
            <span className="field-hint">Auto-fills or editable</span>
          </label>
          <input
            id="entry-desc"
            type="text"
            className="field-input"
            placeholder="e.g. Dettol 4L"
            value={itemDescription}
            onChange={(e) => {
              setItemDescription(e.target.value);
              setDescriptionTouched(true);
            }}
          />
        </div>

        <div>
          <span className="field-label">
            <span>Issue Type *</span>
            <span className="field-hint">Required</span>
          </span>
          <div className="issue-toggle-grid" role="group" aria-label="Issue Type">
            <button
              type="button"
              className={`issue-toggle-btn ${
                issueType === 'Production Issue' ? 'active-production' : ''
              }`}
              onClick={() => {
                setIssueType('Production Issue');
                setFormError(null);
              }}
              aria-pressed={issueType === 'Production Issue'}
            >
              <Factory size={20} color="#fb7185" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  Production Issue
                </div>
                <div className="issue-subtext">
                  Factory Claim / Seal / Defect
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`issue-toggle-btn ${
                issueType === 'Handling / Warehouse Issue' ? 'active-handling' : ''
              }`}
              onClick={() => {
                setIssueType('Handling / Warehouse Issue');
                setFormError(null);
              }}
              aria-pressed={issueType === 'Handling / Warehouse Issue'}
            >
              <Wrench size={20} color="#fbbf24" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  Handling / Warehouse Issue
                </div>
                <div className="issue-subtext">
                  Forklift / Drop / Stacking
                </div>
              </div>
            </button>
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="entry-supervisor-input">
            <span>Verified By (Supervisor Name) *</span>
            <UserCheck size={14} />
          </label>

          {supervisors.length > 0 && (
            <div className="chip-row" aria-label="Saved supervisor quick-chips">
              {supervisors.map((sup) => (
                <button
                  key={sup}
                  type="button"
                  className={`chip-btn ${verifiedBy === sup ? 'active' : ''}`}
                  onClick={() => {
                    setVerifiedBy(sup);
                    setFormError(null);
                  }}
                >
                  {sup}
                </button>
              ))}
            </div>
          )}

          <input
            id="entry-supervisor-input"
            type="text"
            className="field-input"
            placeholder="Enter your name (remembered on this device)"
            value={verifiedBy}
            onChange={(e) => {
              setVerifiedBy(e.target.value);
              setFormError(null);
            }}
            required
          />
          {supervisors.length === 0 && (
            <p className="field-helper-note">
              Names entered on this device (or configured in Handover Setup) appear as quick-chips automatically.
            </p>
          )}
        </div>

        <div>
          <label className="field-label" htmlFor="entry-remarks">
            <span>Remarks (Optional)</span>
          </label>
          <input
            id="entry-remarks"
            type="text"
            className="field-input"
            placeholder="Batch #, pallet location, or damage note..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </div>

        {formError && (
          <div role="alert" className="form-error-banner">
            <AlertCircle size={17} style={{ flexShrink: 0 }} />
            <span>{formError}</span>
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          style={{ width: '100%', minHeight: '52px', fontSize: '0.98rem' }}
        >
          {isSubmitting ? (
            <>
              <Loader2
                size={18}
                style={{ animation: 'spin 0.85s linear infinite' }}
              />
              <span>Logging &amp; Syncing...</span>
            </>
          ) : (
            <>
              <CheckCircle2 size={18} />
              <span>Log Damage Entry</span>
            </>
          )}
        </button>
      </form>
    </section>
  );
}
