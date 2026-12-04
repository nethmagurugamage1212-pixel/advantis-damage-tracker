import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  CloudOff,
  CopyPlus,
  Factory,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { LastEntryTemplate } from '../services/storage';
import type { DamageRecord, IssueType, SkuItem } from '../types/damage';
import { getColomboToday } from '../utils/date';
import { AddSkuModal } from './AddSkuModal';

interface DamageEntryFormProps {
  skuMaster: SkuItem[];
  supervisors: string[];
  initialSupervisor: string;
  lastEntryTemplate: LastEntryTemplate | null;
  pendingCount: number;
  isSubmitting: boolean;
  onSaveNewSku: (sku: SkuItem) => Promise<void>;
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
  onSaveNewSku,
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
  const [addSkuOpen, setAddSkuOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [repeatedNotice, setRepeatedNotice] = useState(false);

  const { exactMap, upperMap } = useMemo(() => {
    const exact = new Map<string, SkuItem>();
    const upper = new Map<string, SkuItem>();
    for (const item of skuMaster) {
      exact.set(item.code, item);
      upper.set(item.code.toUpperCase(), item);
    }
    return { exactMap: exact, upperMap: upper };
  }, [skuMaster]);

  const findMatchedSku = (rawCode: string): SkuItem | null => {
    const trimmed = rawCode.trim();
    if (!trimmed) return null;
    return exactMap.get(trimmed) ?? upperMap.get(trimmed.toUpperCase()) ?? null;
  };

  const skuSearchIndex = useMemo(
    () =>
      skuMaster.map((sku) => ({
        sku,
        codeLower: sku.code.toLowerCase(),
        descLower: sku.description.toLowerCase(),
      })),
    [skuMaster],
  );

  const filteredSuggestions = useMemo(() => {
    const MAX_MATCHES = 15;
    const q = itemCode.trim().toLowerCase();
    if (!q) return skuMaster.slice(0, MAX_MATCHES);

    const prefixMatches: SkuItem[] = [];
    const substringMatches: SkuItem[] = [];

    for (let i = 0; i < skuSearchIndex.length; i += 1) {
      const entry = skuSearchIndex[i];
      if (entry.codeLower.startsWith(q)) {
        prefixMatches.push(entry.sku);
        if (prefixMatches.length >= MAX_MATCHES) break;
      } else if (
        entry.codeLower.includes(q) ||
        entry.descLower.includes(q)
      ) {
        if (substringMatches.length < MAX_MATCHES) {
          substringMatches.push(entry.sku);
        }
      }
    }

    return [...prefixMatches, ...substringMatches].slice(0, MAX_MATCHES);
  }, [itemCode, skuMaster, skuSearchIndex]);

  const matchedSku = useMemo(
    () => {
      const trimmed = itemCode.trim();
      if (!trimmed) return null;
      return exactMap.get(trimmed) ?? upperMap.get(trimmed.toUpperCase()) ?? null;
    },
    [exactMap, upperMap, itemCode],
  );

  const displayedDescription = descriptionTouched
    ? itemDescription
    : matchedSku?.description || itemDescription;

  const handleCodeChange = (rawVal: string) => {
    setItemCode(rawVal);
    setShowSuggestions(true);
    setFormError(null);

    const exact = findMatchedSku(rawVal);
    if (exact) {
      setItemDescription(exact.description);
      setDescriptionTouched(false);
    } else if (!descriptionTouched) {
      setItemDescription('');
    }
  };

  const handleCodeBlur = (rawVal: string) => {
    const exact = findMatchedSku(rawVal);
    if (exact) {
      setItemCode(exact.code);
      setItemDescription(exact.description);
      setDescriptionTouched(false);
    }
    setTimeout(() => setShowSuggestions(false), 180);
  };

  const handleCodeKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const exact = findMatchedSku(e.currentTarget.value);
      if (exact) {
        setItemCode(exact.code);
        setItemDescription(exact.description);
        setDescriptionTouched(false);
      } else if (filteredSuggestions.length === 1) {
        handleSelectSku(filteredSuggestions[0]);
      }
      setShowSuggestions(false);
    }
  };

  const handleSelectSku = (sku: SkuItem) => {
    setItemCode(sku.code);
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

    const cleanCode = matchedSku ? matchedSku.code : itemCode.trim();
    const cleanSupervisor = verifiedBy.trim();

    if (!date) {
      setFormError('Please pick a date.');
      return;
    }
    if (!cleanCode) {
      setFormError('Step 1: Please enter an Item Code.');
      return;
    }
    if (!issueType) {
      setFormError('Step 3: Please tap Factory Defect or Warehouse / Drop.');
      return;
    }
    if (!cleanSupervisor) {
      setFormError('Step 4: Please enter your name.');
      return;
    }

    await onSubmitRecord({
      Date: date,
      Item_Code: cleanCode,
      Item_Description: displayedDescription.trim() || matchedSku?.description || '',
      Quantity: Math.max(1, Number(quantity) || 1),
      Issue_Type: issueType,
      Verified_By: cleanSupervisor,
      Remarks: remarks.trim(),
    });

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
      className="glass-card panel-card entry-form-card no-print"
      aria-label="Log Damaged Item"
    >
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="section-title">
            <ClipboardPlus size={20} color="#38bdf8" />
            <span>Log Damaged Item</span>
          </h2>
          <p className="section-desc">
            Easy 4-step entry • Saves even without Wi-Fi
          </p>
        </div>
        <span className="mono sku-count-pill">
          {skuMaster.length} Item{skuMaster.length === 1 ? '' : 's'}
        </span>
      </div>

      {(lastEntryTemplate || pendingCount > 0) && (
        <div className="smart-floor-bar">
          {lastEntryTemplate && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '46px', flex: '1 1 auto', fontSize: '0.84rem' }}
              onClick={handleRepeatLastEntry}
            >
              <CopyPlus size={16} color="#38bdf8" />
              <span>
                {repeatedNotice
                  ? `Filled ${lastEntryTemplate.Item_Code}!`
                  : `Repeat Last (${lastEntryTemplate.Item_Code})`}
              </span>
            </button>
          )}

          {pendingCount > 0 && (
            <div className="offline-vault-pill" role="status">
              <CloudOff size={15} />
              <span>{pendingCount} Waiting to Sync</span>
            </div>
          )}
        </div>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        {/* STEP 1: PICK ITEM */}
        <div className="step-box glass-subcard">
          <div className="step-heading">
            <span className="step-badge">1</span>
            <span>Pick or Type Item</span>
          </div>

          <div className="autocomplete-wrap" style={{ marginBottom: '10px' }}>
            <label className="field-label" htmlFor="entry-sku">
              <span>Item Code *</span>
            </label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch', flexWrap: 'wrap' }}>
              <input
                id="entry-sku"
                type="text"
                className="field-input mono"
                style={{ flex: '1 1 180px', minWidth: 0 }}
                placeholder="Type, paste, or scan item code"
                value={itemCode}
                onChange={(e) => handleCodeChange(e.target.value)}
                onFocus={() => setShowSuggestions(true)}
                onBlur={(e) => handleCodeBlur(e.target.value)}
                onKeyDown={handleCodeKeyDown}
                autoComplete="off"
                required
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{
                  minHeight: '48px',
                  padding: '8px 12px',
                  fontSize: '0.8rem',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                onClick={() => {
                  setShowSuggestions(false);
                  setAddSkuOpen(true);
                }}
              >
                <PackagePlus size={15} color="#38bdf8" />
                <span>+ Add New SKU</span>
              </button>
            </div>

            {showSuggestions && filteredSuggestions.length > 0 && (
              <div
                className="autocomplete-list"
                role="listbox"
                aria-label="Item Suggestions"
              >
                {filteredSuggestions.map((sku) => {
                  const metaBadge = [sku.prodClass, sku.smallestUom ?? sku.uom]
                    .filter(Boolean)
                    .join(' · ');
                  return (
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
                          fontSize: '0.84rem',
                          flexShrink: 0,
                        }}
                      >
                        {sku.code}
                      </span>
                      <span className="autocomplete-right">
                        <span className="autocomplete-desc">{sku.description}</span>
                        {metaBadge && (
                          <span className="uom-meta-badge mono">{metaBadge}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor="entry-desc">
              <span>Item Name</span>
              {matchedSku &&
              (matchedSku.prodClass || matchedSku.smallestUom || matchedSku.uom || matchedSku.caseUom) ? (
                <span className="uom-meta-badge mono">
                  {[
                    matchedSku.prodClass,
                    matchedSku.smallestUom ?? matchedSku.uom,
                    matchedSku.caseUom
                      ? `${matchedSku.caseUom}${matchedSku.eachPerCase ? `(${matchedSku.eachPerCase})` : ''}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              ) : (
                <span className="field-hint">Auto-fills</span>
              )}
            </label>
            <input
              id="entry-desc"
              type="text"
              className="field-input"
              placeholder="Item description (auto-fills)"
              value={displayedDescription}
              onChange={(e) => {
                setItemDescription(e.target.value);
                setDescriptionTouched(true);
              }}
            />
          </div>
        </div>

        {/* STEP 2: HOW MANY DAMAGED */}
        <div className="step-box glass-subcard">
          <div className="step-heading">
            <span className="step-badge">2</span>
            <span>How Many Damaged?</span>
          </div>

          <div className="qty-stepper">
            <button
              type="button"
              className="qty-btn qty-btn-lg"
              aria-label="Minus 1"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
            >
              <Minus size={22} />
            </button>
            <input
              id="entry-qty"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              className="field-input qty-input tabular"
              style={{ fontSize: '1.3rem', minHeight: '54px' }}
              value={quantity}
              onChange={(e) => handleQuantityChange(e.target.value)}
            />
            <button
              type="button"
              className="qty-btn qty-btn-lg"
              aria-label="Plus 1"
              onClick={() => setQuantity((q) => q + 1)}
            >
              <Plus size={22} />
            </button>
          </div>

          <div className="qty-quick-row">
            {[1, 5, 10, 20].map((inc) => (
              <button
                key={inc}
                type="button"
                className="chip-btn"
                style={{ flex: '1 1 0', justifyContent: 'center' }}
                onClick={() => setQuantity((q) => q + inc)}
              >
                +{inc}
              </button>
            ))}
          </div>
        </div>

        {/* STEP 3: WHY IS IT DAMAGED */}
        <div className="step-box glass-subcard">
          <div className="step-heading">
            <span className="step-badge">3</span>
            <span>Why Is It Damaged? *</span>
          </div>

          <div className="issue-toggle-grid" role="group" aria-label="Why is it damaged">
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
              <Factory size={22} color="#fb7185" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  Factory Defect
                </div>
                <div className="issue-subtext">
                  Leaking / Bad seal (Production)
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
              <Wrench size={22} color="#fbbf24" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  Warehouse / Drop
                </div>
                <div className="issue-subtext">
                  Dropped / Forklift / Handling
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* STEP 4: YOUR NAME & DATE */}
        <div className="step-box glass-subcard">
          <div className="step-heading">
            <span className="step-badge">4</span>
            <span>Your Name &amp; Date</span>
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="field-label" htmlFor="entry-supervisor-input">
              <span>Your Name *</span>
              <UserCheck size={14} />
            </label>

            {supervisors.length > 0 && (
              <div className="chip-row" aria-label="Tap your name">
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
              placeholder="Type your name"
              value={verifiedBy}
              onChange={(e) => {
                setVerifiedBy(e.target.value);
                setFormError(null);
              }}
              required
            />
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="entry-date">
                <span>Date</span>
                <button
                  type="button"
                  onClick={() => setDate(getColomboToday())}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--accent-sky-text)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Today
                </button>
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
              <label className="field-label" htmlFor="entry-remarks">
                <span>Short Note (Optional)</span>
              </label>
              <input
                id="entry-remarks"
                type="text"
                className="field-input"
                placeholder="e.g. Pallet 4, leaking"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
          </div>
        </div>

        {formError && (
          <div role="alert" className="form-error-banner">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{formError}</span>
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          style={{
            width: '100%',
            minHeight: '56px',
            fontSize: '1.02rem',
            letterSpacing: '0.01em',
          }}
        >
          {isSubmitting ? (
            <>
              <Loader2
                size={20}
                style={{ animation: 'spin 0.85s linear infinite' }}
              />
              <span>SAVING...</span>
            </>
          ) : (
            <>
              <CheckCircle2 size={20} />
              <span>SAVE DAMAGE ENTRY</span>
            </>
          )}
        </button>
      </form>

      {addSkuOpen && (
        <AddSkuModal
          initialCode={itemCode}
          onClose={() => setAddSkuOpen(false)}
          onSaveSku={async (sku) => {
            await onSaveNewSku(sku);
            setItemCode(sku.code);
            setItemDescription(sku.description);
            setDescriptionTouched(false);
            setFormError(null);
          }}
        />
      )}
    </section>
  );
}
