# Payment Ready

A working pilot for UK subcontractors who prepare applications for payment. It checks a project valuation and client evidence before the contractor approves and exports the pack. See [the pilot decision](PILOT.md) for a proposed customer test.

## Run locally

Use Node.js 22.13+ and npm. From the payment-ready directory, run the following commands.

```sh
npm ci
npm test
npm run dev
```

Open http://localhost:3000. Use `npm run build` and `npm start` for the Next.js server. On a static host, run `npm run build:site` and serve the entire `out/` directory over HTTPS, including nested index pages, the JS chunks and the reader directory. HTTPS or localhost is required for browser cryptography. No third-party keys are needed. The prebuild and predev scripts copy local document workers and OCR data from npm packages.

## Try the product

- **Home** at `/` includes a walkthrough, proposed subscription prices and the existing Calendly booking link. No payment is taken.
- **Workspace** at `/app/` creates and saves real applications. Load the editable Westfield House example to inspect two original text files. Check each file against the suggested values, select the confirmation box and save details for each file. The report should calculate £21,000 from £80,000 gross, £4,000 retention and £55,000 previously certified net. Enter a reviewer, confirm, approve and download the ZIP.
- **Sample report** at `/sample/` preserves the detailed fixture-based Riverside Apartments demonstration. This illustrates granular line-item, date and compliance checks against fictional records. The live workspace works with cumulative totals and an editable evidence checklist.
- **Feedback and activity** records client corrections. Add a requirement to include it in this and the next application for that project. Starting the next period carries forward contract details, variations and requirements. Confirm the new dates, figures, variation approvals and evidence afresh.

## Calculation and review

Financial values are integer pence. Enter cumulative base work excluding variations. Add the cumulative value claimed for each variation, including signed deductions. The revised contract includes approved variations. The valuation includes all attempted claims, but unsigned or unapproved variations block approval. Deduct percentage retention on the gross valuation, rounded to the penny, and the previous cumulative **net** certificate after retention. Check stated amounts, contract limits, file references, expiry dates and outstanding evidence. Dates are calendar-day calculations from user-entered terms. Review any warnings. The software does not decide legal entitlement, verify signatures or guarantee payment.

The document reader runs in-browser. It suggests document types, references, expiry dates and amounts using text parsing and English OCR, with excerpts for review. Limits are 12 MB per file and 50 MB per application. Extraction covers up to 30 PDF pages including up to three scans, 500 KB UTF-8 CSV or text, and 5 MB of selected Office XML. Complex layouts, large files and handwriting may need manual entry. A confidence label describes matching rules, not a probability of correctness.

Draft PDFs are available before approval. An approved ZIP includes the application PDF, evidence index, review checklist and original file bytes. The PDF uses standard Western European fonts. Check unsupported characters before sending. Changes to documents, figures or feedback reopen approval. Submission is manual.

## Data and deployment

This pilot uses IndexedDB on one device and browser profile. It does not send documents to an external processing API. Clearing site data, private browsing or browser eviction can remove records. Anyone with access to that browser profile can see them. Use a private device and authorised, redacted documents. Retain originals and downloads separately. Local activity history and typed approvals are not authenticated signatures or tamper-proof records.

The optional environment variables `DEMO_USER` and `DEMO_PASSWORD` activate the original HTTP Basic gate in a Next.js server deployment. Set both before starting the server. **Static builds do not run middleware.** Use host-level access controls for a private static pilot. This release has no team accounts, server sync, live subscriptions or portal submission.

## Verification

Vitest covers the existing sample engine, project forms, calculations, file parsing, review, local persistence, concurrent edits, client feedback, approval and PDF/ZIP contents. The synthetic lifecycle test exercises the complete storage and export path with two original files.
