"use client";

import { useState, type FormEvent } from "react";
import { format } from "date-fns";
import {
  Calculator,
  ChevronDown,
  ClipboardList,
  FolderOpen,
  Plus,
  Trash2,
} from "lucide-react";
import { formatGBP } from "@/domain/money";
import { formatDate } from "@/lib/dates";
import { checkPack } from "./checks";
import {
  documentTypes,
  type DocumentType,
  type Pack,
  type Requirement,
} from "./types";
import styles from "./project-form.module.css";

type Props = {
  initial?: Pack;
  preset?: Requirement[];
  onSave: (pack: Pack) => void;
  onCancel: () => void;
  busy: boolean;
};

const terms: [keyof Pack["terms"], string, number][] = [
  ["applicationDayOfMonth", "Application day of month", 31],
  ["dueDateDaysAfterApplication", "Days from application to due date", 365],
  [
    "paymentNoticeDaysAfterDueDate",
    "Days from due date to payment notice",
    365,
  ],
  ["finalPaymentDaysAfterDueDate", "Days from due date to final payment", 365],
  [
    "payLessNoticeDaysBeforeFinal",
    "Pay less notice days before final payment",
    365,
  ],
];

function rule(type: DocumentType): Requirement {
  return {
    id: crypto.randomUUID(),
    type,
    label: type === "Other" ? "" : type,
    needsExpiry: type === "Certificate",
  };
}

function newProject(preset: Requirement[]): Pack {
  const now = new Date();
  const today = format(now, "yyyy-MM-dd");
  const defaults = (["Contract", "Valuation"] as const)
    .filter((type) => !preset.some((r) => r.type === type))
    .map(rule);
  return {
    id: crypto.randomUUID(),
    revision: 0,
    name: "",
    reference: "",
    client: "",
    company: "",
    number: 1,
    periodEnd: today,
    submissionDate: today,
    terms: {
      applicationDayOfMonth: now.getDate(),
      dueDateDaysAfterApplication: 7,
      paymentNoticeDaysAfterDueDate: 5,
      finalPaymentDaysAfterDueDate: 28,
      payLessNoticeDaysBeforeFinal: 7,
    },
    contractPence: 0,
    workPence: 0,
    previousPence: 0,
    retentionPercent: 0,
    variations: [],
    requirements: [...defaults, ...preset],
    documents: [],
    feedback: [],
    history: [],
  };
}

// Accept amounts copied from UK statements, but never silently round fractions of a penny.
function MoneyField({
  label,
  initial,
  onChange,
  optional,
  positive,
  signed,
}: {
  label: string;
  initial?: number;
  onChange: (pence: number | undefined) => void;
  optional?: boolean;
  positive?: boolean;
  signed?: boolean;
}) {
  return (
    <label className="ws-field">
      {label}
      <span className={styles.money}>
        <span aria-hidden>£</span>
        <input
          required={!optional}
          inputMode={signed ? "text" : "decimal"}
          defaultValue={initial === undefined ? "" : (initial / 100).toFixed(2)}
          placeholder={optional ? "Optional" : "0.00"}
          onFocus={(event) => event.currentTarget.select()}
          onChange={({ currentTarget: input }) => {
            const value = input.value.trim().replace(/^(-?)£\s*/, "$1");
            const valid =
              /^-?(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(
                value,
              );
            const [whole, fraction = ""] = value
              .replace(/[-,]/g, "")
              .split(".");
            const pence =
              (Number(whole) * 100 + Number(fraction.padEnd(2, "0"))) *
              (value.startsWith("-") ? -1 : 1);
            const error = !input.value
              ? ""
              : !valid
                ? "Enter a GBP amount with up to nine digits and two decimal places."
                : positive && pence <= 0
                  ? "Enter a value greater than zero."
                  : !signed && pence < 0
                    ? "Enter zero or a positive amount."
                    : "";
            input.setCustomValidity(error);
            onChange(input.value && !error ? pence : undefined);
          }}
        />
      </span>
    </label>
  );
}

function Requirements({
  items,
  change,
}: {
  items: Requirement[];
  change: (items: Requirement[]) => void;
}) {
  const [editing, setEditing] = useState<string>();
  const update = (id: string, patch: Partial<Requirement>) =>
    change(
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  return (
    <section className={`ws-card ${styles.section}`}>
      <h2>
        <ClipboardList aria-hidden />
        Client requirements
      </h2>
      <p className="ws-muted">
        Choose the evidence your client needs. Open a requirement to edit it.
      </p>
      <ul className={styles.requirements}>
        {items.map((item, index) => (
          <li key={item.id}>
            <details
              open={editing === item.id}
              onToggle={(event) => {
                const open = event.currentTarget.open;
                setEditing((current) =>
                  open ? item.id : current === item.id ? undefined : current,
                );
              }}
            >
              <summary>
                <span>
                  {item.label || "Custom requirement"}
                  {item.needsExpiry && <small>Expiry date required</small>}
                </span>
                <ChevronDown size={16} aria-hidden />
              </summary>
              <div className={styles.rule}>
                <label className="ws-field">
                  Requirement name
                  <input
                    autoFocus={editing === item.id}
                    required
                    pattern=".*\S.*"
                    maxLength={120}
                    value={item.label}
                    placeholder="e.g. Signed site diary"
                    onChange={(event) =>
                      update(item.id, { label: event.target.value })
                    }
                  />
                </label>
                <label className="ws-field">
                  Document type
                  <select
                    value={item.type}
                    onChange={(event) => {
                      const type = event.target.value as DocumentType;
                      update(item.id, {
                        type,
                        label: item.label === item.type ? type : item.label,
                      });
                    }}
                  >
                    {documentTypes.map((type) => (
                      <option key={type}>{type}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={item.needsExpiry}
                    onChange={(event) =>
                      update(item.id, { needsExpiry: event.target.checked })
                    }
                  />
                  Require an expiry date
                </label>
              </div>
            </details>
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove requirement ${item.label || index + 1}`}
              onClick={() => change(items.filter((r) => r.id !== item.id))}
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <label className="ws-field">
        <span className="sr-only">Add requirement</span>
        <select
          value=""
          onChange={(event) => {
            const item = rule(event.target.value as DocumentType);
            change([...items, item]);
            setEditing(item.id);
          }}
        >
          <option value="" disabled>
            + Add requirement
          </option>
          {documentTypes.map((type) => (
            <option key={type} value={type}>
              {type === "Other" ? "Custom requirement" : type}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}

export function ProjectForm({
  initial,
  preset = [],
  onSave,
  onCancel,
  busy,
}: Props) {
  const [pack, setPack] = useState(() => initial ?? newProject(preset));
  const [fixedDay, setFixedDay] = useState(Boolean(initial));
  const set = (patch: Partial<Pack>) =>
    setPack((current) => ({ ...current, ...patch }));
  const updateVariation = (
    id: string,
    patch: Partial<Pack["variations"][number]>,
  ) =>
    set({
      variations: pack.variations.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    });
  const {
    variationsPence: variations,
    retentionPence: retention,
    duePence: due,
    dueDate,
    finalDate,
  } = checkPack(pack);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !event.currentTarget.reportValidity()) return;
    const requirements = pack.requirements.map((r) => ({
      ...r,
      label: r.label.trim(),
    }));
    onSave({
      ...pack,
      name: pack.name.trim(),
      reference: pack.reference.trim(),
      company: pack.company.trim(),
      client: pack.client.trim(),
      variations: pack.variations.map((row) => ({
        ...row,
        label: row.label.trim(),
      })),
      requirements,
      documents: pack.documents.map((doc) => {
        if (!doc.requirementId) return doc;
        const next = requirements.find((r) => r.id === doc.requirementId);
        const previous = initial?.requirements.find(
          (r) => r.id === doc.requirementId,
        );
        if (!next || next.type !== doc.type)
          return { ...doc, requirementId: undefined, verified: false };
        if (
          previous?.label !== next.label ||
          previous.needsExpiry !== next.needsExpiry
        )
          return { ...doc, verified: false };
        return doc;
      }),
      approvedAt: undefined,
      approvedBy: undefined,
    });
  }

  return (
    <form className={styles.form} onSubmit={submit} aria-busy={busy}>
      <header>
        <h1 className="ws-title">
          {initial
            ? initial.revision
              ? "Edit project"
              : "Next application"
            : "New project"}
        </h1>
        <p className="ws-muted">
          {initial?.approvedAt
            ? "Saving changes will reopen this pack for approval."
            : initial?.revision === 0
              ? "Enter the new cumulative valuation and previous net certificate. Confirm the new dates and variations, then attach fresh evidence."
              : "Enter the details for this payment application. You can update them before approval."}
        </p>
      </header>
      <fieldset disabled={busy} className={styles.layout}>
        <div className={styles.column}>
          <section className={`ws-card ${styles.section}`}>
            <h2>
              <FolderOpen aria-hidden />
              Project details
            </h2>
            <div className={styles.grid}>
              <label className="ws-field">
                Project name
                <input
                  required
                  pattern=".*\S.*"
                  maxLength={120}
                  placeholder="e.g. Riverside Apartments"
                  value={pack.name}
                  onChange={(event) => set({ name: event.target.value })}
                />
              </label>
              <label className="ws-field">
                Project reference
                <input
                  required
                  pattern=".*\S.*"
                  maxLength={60}
                  placeholder="e.g. RSA-102"
                  value={pack.reference}
                  onChange={(event) => set({ reference: event.target.value })}
                />
              </label>
              <label className="ws-field">
                Client or main contractor
                <input
                  required
                  pattern=".*\S.*"
                  maxLength={120}
                  placeholder="Client name"
                  value={pack.client}
                  onChange={(event) => set({ client: event.target.value })}
                />
              </label>
              <label className="ws-field">
                Your company
                <input
                  required
                  pattern=".*\S.*"
                  maxLength={120}
                  placeholder="Subcontractor name"
                  value={pack.company}
                  onChange={(event) => set({ company: event.target.value })}
                />
              </label>
            </div>
            <div className={styles.dates}>
              <label className="ws-field">
                Application no.
                <input
                  type="number"
                  min={1}
                  max={999999}
                  required
                  defaultValue={pack.number}
                  onChange={(event) =>
                    set({ number: Number(event.target.value) })
                  }
                />
              </label>
              <label className="ws-field">
                Period end
                <input
                  type="date"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={pack.periodEnd}
                  onChange={(event) => set({ periodEnd: event.target.value })}
                />
              </label>
              <label className="ws-field">
                Submission date
                <input
                  type="date"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={pack.submissionDate}
                  onChange={(event) => {
                    const submissionDate = event.target.value;
                    set({
                      submissionDate,
                      terms:
                        fixedDay || !submissionDate
                          ? pack.terms
                          : {
                              ...pack.terms,
                              applicationDayOfMonth: Number(
                                submissionDate.slice(-2),
                              ),
                            },
                    });
                  }}
                />
              </label>
            </div>
            <details className={styles.terms}>
              <summary>
                <span>Payment terms</span>
                {dueDate && finalDate && finalDate.length === 10 && (
                  <small>
                    Due {formatDate(dueDate)} · Final payment{" "}
                    {formatDate(finalDate)}
                  </small>
                )}
                <ChevronDown size={16} aria-hidden />
              </summary>
              <p className="ws-muted">
                Check these dates against the subcontract. The application day
                sets the payment timetable.
              </p>
              <div className={styles.grid}>
                {terms.map(([key, label, max]) => (
                  <label key={key} className="ws-field">
                    {label}
                    <input
                      type="number"
                      required
                      min={key === "applicationDayOfMonth" ? 1 : 0}
                      max={max}
                      value={
                        Number.isFinite(pack.terms[key]) ? pack.terms[key] : ""
                      }
                      onChange={(event) => {
                        if (key === "applicationDayOfMonth") setFixedDay(true);
                        set({
                          terms: {
                            ...pack.terms,
                            [key]: event.target.valueAsNumber,
                          },
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            </details>
          </section>

          <section className={`ws-card ${styles.section}`}>
            <h2>
              <Calculator aria-hidden />
              Valuation
            </h2>
            <p className="ws-muted">
              Enter cumulative figures in GBP. Exclude variations from the work
              completed.
            </p>
            <div className={styles.grid}>
              <MoneyField
                label="Original contract value"
                initial={initial?.contractPence}
                positive
                onChange={(value) => set({ contractPence: value ?? 0 })}
              />
              <MoneyField
                label="Work completed to date"
                initial={initial?.revision ? initial.workPence : undefined}
                onChange={(value) => set({ workPence: value ?? 0 })}
              />
              <MoneyField
                label="Previously certified (net)"
                initial={
                  initial?.revision === 0 ? undefined : pack.previousPence
                }
                onChange={(value) => set({ previousPence: value ?? 0 })}
              />
              <label className="ws-field">
                Retention (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  required
                  defaultValue={pack.retentionPercent}
                  onChange={(event) =>
                    set({ retentionPercent: Number(event.target.value) })
                  }
                />
              </label>
            </div>
            <MoneyField
              label="Stated amount due for comparison (optional)"
              initial={initial?.claimedPence}
              optional
              onChange={(value) => set({ claimedPence: value })}
            />
            <div className={styles.variations}>
              <h3>Variations</h3>
              {pack.variations.length > 0 && (
                <p className="ws-muted">
                  Include the amount claimed to date. Each variation needs
                  approval and a signature.
                </p>
              )}
              {pack.variations.map((row, index) => (
                <fieldset key={row.id} className={styles.variation}>
                  <legend className="sr-only">Variation {index + 1}</legend>
                  <div className={styles.grid}>
                    <label className="ws-field">
                      Variation description
                      <input
                        autoFocus={!row.label}
                        required
                        pattern=".*\S.*"
                        maxLength={120}
                        value={row.label}
                        placeholder="e.g. Additional cabling"
                        onChange={(event) =>
                          updateVariation(row.id, { label: event.target.value })
                        }
                      />
                    </label>
                    <MoneyField
                      label="Amount claimed"
                      initial={row.amountPence}
                      signed
                      onChange={(value) =>
                        updateVariation(row.id, { amountPence: value ?? 0 })
                      }
                    />
                  </div>
                  <div className={styles.flags}>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={row.approved}
                        onChange={(event) =>
                          updateVariation(row.id, {
                            approved: event.target.checked,
                          })
                        }
                      />
                      Approved
                    </label>
                    <label className={styles.check}>
                      <input
                        type="checkbox"
                        checked={row.signed}
                        onChange={(event) =>
                          updateVariation(row.id, {
                            signed: event.target.checked,
                          })
                        }
                      />
                      Signed
                    </label>
                    <button
                      className={styles.remove}
                      type="button"
                      aria-label={`Remove variation ${row.label || index + 1}`}
                      onClick={() =>
                        set({
                          variations: pack.variations.filter(
                            (v) => v.id !== row.id,
                          ),
                        })
                      }
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                </fieldset>
              ))}
              <button
                type="button"
                className={styles.add}
                onClick={() =>
                  set({
                    variations: [
                      ...pack.variations,
                      {
                        id: crypto.randomUUID(),
                        label: "",
                        amountPence: 0,
                        approved: false,
                        signed: false,
                      },
                    ],
                  })
                }
              >
                <Plus size={16} aria-hidden />
                Add variation
              </button>
            </div>
          </section>
        </div>

        <div className={styles.column}>
          <Requirements
            items={pack.requirements}
            change={(requirements) => set({ requirements })}
          />
          <section className={`ws-card ${styles.section} ${styles.total}`}>
            <h2>Application summary</h2>
            <dl>
              <div>
                <dt>Base work</dt>
                <dd>{formatGBP(pack.workPence)}</dd>
              </div>
              <div>
                <dt>Variations claimed</dt>
                <dd>{formatGBP(variations)}</dd>
              </div>
              <div>
                <dt>Less retention</dt>
                <dd>{formatGBP(retention)}</dd>
              </div>
              <div>
                <dt>Less previously certified</dt>
                <dd>{formatGBP(pack.previousPence)}</dd>
              </div>
              <div aria-live="polite" aria-atomic>
                <dt>Estimated amount due</dt>
                <dd>{formatGBP(due)}</dd>
              </div>
            </dl>
            {pack.claimedPence !== undefined && pack.claimedPence !== due && (
              <p className={styles.warning}>
                Your stated amount differs by{" "}
                {formatGBP(Math.abs(pack.claimedPence - due))}.
              </p>
            )}
            <div className={styles.buttons}>
              <button
                type="button"
                className="ws-btn secondary"
                onClick={onCancel}
              >
                Cancel
              </button>
              <button type="submit" className="ws-btn">
                {busy
                  ? "Saving…"
                  : initial
                    ? initial.revision
                      ? "Save changes"
                      : "Create application"
                    : "Create project"}
              </button>
            </div>
          </section>
        </div>
      </fieldset>
    </form>
  );
}
