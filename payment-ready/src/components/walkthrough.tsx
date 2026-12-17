"use client";

import { useState } from "react";
import {
  Check,
  CircleAlert,
  FileCheck2,
  FileText,
  FileSpreadsheet,
  Image as Photo,
  FolderArchive,
  ShieldCheck,
} from "lucide-react";

const steps = [
  [
    "Add your project and files",
    "Enter your contract and valuation, then drop in the evidence your client asks for. Check any details read from the files.",
  ],
  [
    "Review the checks",
    "Compare the claim to your valuation, check retention and see exactly which documents still need attention.",
  ],
  [
    "Download a payment pack",
    "Review the figures and sign off the application. Download the PDF, checklist and original evidence together, ready to send your way.",
  ],
];

export function Walkthrough() {
  const [step, setStep] = useState(0);
  return (
    <div className="tour-layout">
      <div>
        <h2>How it works</h2>
        <div className="tour-controls">
          {steps.map(([title, detail], i) => (
            <button
              key={title}
              aria-expanded={step === i}
              aria-controls="example"
              onClick={() => setStep(i)}
            >
              <span>{title}</span>
              {step === i && <p>{detail}</p>}
            </button>
          ))}
        </div>
      </div>
      <div className="tour-mat">
        <div id="example" className="tour-example" aria-live="polite">
          <div className="tour-head">
            <div>
              <span>Example application</span>
              <h3>Westfield House</h3>
            </div>
            <b>£21,000.00</b>
          </div>
          {step === 0 && (
            <ul>
              <li>
                <FileText /> Signed subcontract.pdf <Check />
              </li>
              <li>
                <FileSpreadsheet /> Valuation 04.xlsx <Check />
              </li>
              <li>
                <Photo /> First fix.jpg <Check />
              </li>
              <li>
                <FileCheck2 /> Insurance.pdf <Check />
              </li>
            </ul>
          )}
          {step === 1 && (
            <ul>
              <li>
                Gross valuation <strong>£80,000.00</strong>
              </li>
              <li>
                Retention at 5% <strong>− £4,000.00</strong>
              </li>
              <li>
                Previously certified <strong>− £55,000.00</strong>
              </li>
              <li className="example-warning">
                <CircleAlert /> Signed delivery note missing
              </li>
            </ul>
          )}
          {step === 2 && (
            <div className="tour-download">
              <FolderArchive size={48} />
              <h3>Westfield House · Pack 04.zip</h3>
              <span>Application, checklist and 5 supporting files</span>
              <b>
                <ShieldCheck size={18} /> Reviewed and approved
              </b>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
