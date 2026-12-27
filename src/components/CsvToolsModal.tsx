import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, AlertTriangle, Copy, Upload } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../store/FinanceContext';
import {
  createCsvTemplate,
  downloadCsvFile,
  exportTransactionsToCsv,
  parseAndValidateCsv,
  type CsvPreviewResult,
} from '../lib/csv';
import { formatPaise } from '../lib/currency';

export function CsvToolsModal() {
  const {
    csvModalOpen,
    csvModalInitialTab,
    closeCsvModal,
    data,
    activeToday,
    importTransactions,
    pushToast,
  } = useFinance();

  const [tab, setTab] = useState<'export' | 'import'>(csvModalInitialTab);
  const [preview, setPreview] = useState<CsvPreviewResult | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    duplicates: number;
    invalid: number;
  } | null>(null);

  useEffect(() => {
    if (csvModalOpen) {
      setTab(csvModalInitialTab);
      setPreview(null);
      setFileName('');
      setImportSummary(null);
    }
  }, [csvModalOpen, csvModalInitialTab]);

  const handleExport = () => {
    const csv = exportTransactionsToCsv(data.transactions);
    downloadCsvFile(`lucent-transactions-${activeToday}.csv`, csv);
    pushToast({
      message: `Exported ${data.transactions.length} stored transaction(s).`,
      variant: 'success',
    });
  };

  const handleDownloadTemplate = () => {
    const csv = createCsvTemplate();
    downloadCsvFile('lucent-import-template.csv', csv);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImportSummary(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateCsv(text, data.transactions, data.subscriptions, activeToday);
      setPreview(result);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!preview || !preview.headerValid) return;
    const validRows = preview.rows
      .filter((r) => r.status === 'valid' && r.normalized)
      .map((r) => r.normalized!);
    const imported = importTransactions(validRows);
    setImportSummary({
      imported,
      duplicates: preview.duplicateCount,
      invalid: preview.invalidCount,
    });
    setPreview(null);
    pushToast({
      message: `Imported ${imported} row(s). Skipped ${preview.duplicateCount} duplicate(s) and ${preview.invalidCount} invalid.`,
      variant: 'success',
    });
  };

  return (
    <BottomSheet
      open={csvModalOpen}
      onClose={closeCsvModal}
      title="CSV Export & Import"
      subtitle="Exact format: date,type,category,amount,note"
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
              tab === 'export'
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
              tab === 'import'
                ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Import CSV
          </button>
        </div>

        {tab === 'export' ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.03] p-4 text-sm text-[var(--text-secondary)] space-y-2">
              <p className="font-medium text-[var(--text-primary)]">Export specifications</p>
              <ul className="space-y-1 text-xs list-disc pl-5">
                <li>Exports <strong>{data.transactions.length}</strong> stored transaction(s) only.</li>
                <li>Derived subscription occurrences are never exported as stored rows.</li>
                <li>Amounts are formatted in rupees (INR), UTF-8 encoded.</li>
                <li>Header: <code className="font-mono">date,type,category,amount,note</code></li>
                <li>Text fields starting with <code className="font-mono">= + - @</code> are safely prefixed with an apostrophe to prevent spreadsheet formula injection.</li>
              </ul>
            </div>

            <button
              type="button"
              onClick={handleExport}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-5 text-sm font-semibold text-[#05110C] transition-transform active:scale-[0.98]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Transactions CSV</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.03] p-4">
              <div className="flex items-center gap-3 min-w-0">
                <FileSpreadsheet className="h-5 w-5 shrink-0 text-[var(--accent-cyan)]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">Need a template?</p>
                  <p className="text-xs text-[var(--text-muted)]">Includes exact required columns and sample rows.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="min-h-[44px] rounded-xl border border-[var(--glass-border)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-white/10"
              >
                Download Template
              </button>
            </div>

            <label className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.02] p-5 text-center transition-colors hover:border-[var(--accent-cyan)]">
              <Upload className="h-5 w-5 text-[var(--accent-cyan)]" aria-hidden="true" />
              <span className="text-sm font-medium text-[var(--text-primary)]">
                {fileName ? `Selected: ${fileName}` : 'Choose a CSV file to preview'}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                Duplicates against stored transactions, derived subscriptions, and earlier rows are always skipped.
              </span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="sr-only" />
            </label>

            {importSummary && (
              <div className="rounded-2xl border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald-soft)] p-4">
                <p className="text-sm font-semibold text-[var(--accent-emerald)]">Import completed</p>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div>
                    <div className="text-lg font-bold text-[var(--text-primary)]">{importSummary.imported}</div>
                    <div className="text-xs text-[var(--text-muted)]">Imported</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-[var(--warning)]">{importSummary.duplicates}</div>
                    <div className="text-xs text-[var(--text-muted)]">Duplicates</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-[var(--danger)]">{importSummary.invalid}</div>
                    <div className="text-xs text-[var(--text-muted)]">Invalid</div>
                  </div>
                </div>
              </div>
            )}

            {preview && !preview.headerValid && (
              <div className="rounded-2xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]">
                {preview.headerError}
              </div>
            )}

            {preview && preview.headerValid && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                  <span className="text-[var(--accent-emerald)]">{preview.validCount} Valid</span>
                  <span className="text-[var(--warning)]">{preview.duplicateCount} Duplicate (skipped)</span>
                  <span className="text-[var(--danger)]">{preview.invalidCount} Invalid (skipped)</span>
                </div>

                <div className="max-h-64 overflow-y-auto rounded-2xl border border-[var(--glass-border)] divide-y divide-[var(--divider)]">
                  {preview.rows.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[var(--text-muted)]">No data rows found in file.</div>
                  ) : (
                    preview.rows.map((r) => (
                      <div key={r.rowNumber} className="flex items-start justify-between gap-3 p-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                            <span className="text-[var(--text-muted)] tabular-nums">#{r.rowNumber}</span>
                            <span className="truncate">
                              {r.raw.date} · {r.raw.type} · {r.raw.category}
                            </span>
                          </div>
                          {r.raw.note && <div className="truncate text-[var(--text-muted)]">{r.raw.note}</div>}
                          {r.reason && (
                            <div
                              className={
                                r.status === 'duplicate' ? 'text-[var(--warning)]' : 'text-[var(--danger)]'
                              }
                            >
                              {r.reason}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right space-y-1">
                          <div className="tabular-nums font-semibold text-[var(--text-primary)]">
                            {r.normalized ? formatPaise(r.normalized.amount) : r.raw.amount}
                          </div>
                          <div
                            className={`inline-flex items-center gap-1 font-semibold ${
                              r.status === 'valid'
                                ? 'text-[var(--accent-emerald)]'
                                : r.status === 'duplicate'
                                  ? 'text-[var(--warning)]'
                                  : 'text-[var(--danger)]'
                            }`}
                          >
                            {r.status === 'valid' && <CheckCircle2 className="h-3.5 w-3.5" />}
                            {r.status === 'duplicate' && <Copy className="h-3.5 w-3.5" />}
                            {r.status === 'invalid' && <AlertTriangle className="h-3.5 w-3.5" />}
                            <span className="capitalize">{r.status}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  disabled={preview.validCount === 0}
                  onClick={handleConfirmImport}
                  className="min-h-[48px] w-full rounded-xl bg-[var(--accent-emerald)] px-5 text-sm font-semibold text-[#05110C] transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Confirm Import ({preview.validCount} valid row{preview.validCount === 1 ? '' : 's'})
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
