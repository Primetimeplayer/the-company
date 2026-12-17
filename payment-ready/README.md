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

- **Product overview** at `/about/` includes a walkthrough, proposed subscription prices and the existing Calendly booking link. No payment is taken.
- **Live demo** at `/` and `/sample/` opens Brightline Electrical Ltd’s fourth application for Westfield House, Birmingham. The fictional starter is cached in its own IndexedDB database. Use **Try uploading my own files** to check local files with the sample. Demo edits and added files stay in memory. Refresh or choose **Reset demo** to start again. Your saved packs are separate.
- **Workspace** at `/app/` creates and saves your own applications in the browser.
- **Feedback and activity** records client corrections. Add a requirement to include it in this and the next application for that project. Starting the next period carries forward contract details, variations and requirements. Confirm the new dates, figures, variation approvals and evidence afresh.

## Run the Westfield House demo

1. Open the live demo. Seven of eight checks pass. The £100,000 subcontract, approved £2,400 emergency lighting variation and 48-hour timesheet are already reviewed. Northgate Build Ltd still needs a signed delivery note.
2. Select **Add delivery note** and **Add sample delivery note**. View DN-2841, confirm the details for the 12 fittings and select **Save details**.
3. Select **Review checks**. All eight checks should pass. The £77,600 of base work and the variation give £80,000 gross. Deduct £4,000 retention and £55,000 previously certified to reach £21,000 net.
4. Enter a reviewer name, confirm and select **Approve pack**. Download the ZIP to show the application and four original PDFs. No submission takes place.

Run `node scripts/demo-files.mjs` to regenerate the fictional evidence in `public/demo/`.

## Calculation and review

Financial values are integer pence. Enter cumulative base work excluding variations. Add the cumulative value claimed for each variation, including signed deductions. The revised contract includes approved variations. The valuation includes all attempted claims, but unsigned or unapproved variations block approval. Deduct percentage retention on the gross valuation, rounded to the penny, and the previous cumulative **net** certificate after retention. Check stated amounts, contract limits, file references, expiry dates and outstanding evidence. Dates are calendar-day calculations from user-entered terms. Review any warnings. The software does not decide legal entitlement, verify signatures or guarantee payment.

The document reader runs in-browser. It suggests document types, references, expiry dates and amounts using text parsing and English OCR, with excerpts for review. Limits are 12 MB per file and 50 MB per application. Extraction covers up to 30 PDF pages including up to three scans, 500 KB UTF-8 CSV or text, and 5 MB of selected Office XML. Complex layouts, large files and handwriting may need manual entry. A confidence label describes matching rules, not a probability of correctness.

Draft PDFs are available before approval. An approved ZIP includes the application PDF, evidence index, review checklist and original file bytes. The PDF uses standard Western European fonts. Check unsupported characters before sending. Changes to documents, figures or feedback reopen approval. Submission is manual.

## Data and deployment

This pilot uses IndexedDB on one device and browser profile. It does not send documents to an external processing API. Clearing site data, private browsing or browser eviction can remove records. Anyone with access to that browser profile can see them. Use a private device and authorised, redacted documents. Retain originals and downloads separately. Local activity history and typed approvals are not authenticated signatures or tamper-proof records.

The optional environment variables `DEMO_USER` and `DEMO_PASSWORD` activate the original HTTP Basic gate in a Next.js server deployment. Set both before starting the server. **Static builds do not run middleware.** Use host-level access controls for a private static pilot. This release has no team accounts, server sync, live subscriptions or portal submission.

## Verification

Vitest covers the existing sample engine, project forms, calculations, file parsing, review, local persistence, concurrent edits, client feedback, approval and PDF/ZIP contents. The synthetic lifecycle test exercises the complete storage and export path with all four demo PDFs.
