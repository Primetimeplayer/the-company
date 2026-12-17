import {
  Calculator,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileText,
  FolderCheck,
  Files,
  ShieldCheck,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { MobileMenu } from "@/components/mobile-menu";
import { Walkthrough } from "@/components/walkthrough";
import { WALKTHROUGH_URL } from "@/lib/config";
import "./home.css";

const benefits = [
  {
    icon: Calculator,
    title: "Check the numbers",
    detail: "Reconcile valuations, retention and previously certified amounts.",
  },
  {
    icon: FolderCheck,
    title: "Catch missing evidence",
    detail: "Spot missing files, mismatched references and expired documents.",
  },
  {
    icon: Files,
    title: "Build your payment pack",
    detail:
      "Download a checked PDF application and all your evidence in one ZIP.",
  },
];
const plans = [
  ["Starter", 39, "2 active projects", "5 payment packs a month"],
  ["Professional", 99, "10 active projects", "25 payment packs a month"],
  ["Business", 199, "Multiple team members", "75 payment packs a month"],
];
const questions = [
  [
    "Who is Payment Ready for?",
    "UK subcontractors who prepare applications for payment, including electrical, roofing, plumbing and fit-out businesses. You can keep your existing accounts software and submit through your client’s usual channel.",
  ],
  [
    "Which files can I use?",
    "Add PDF, XLSX, DOCX, CSV and text files, or JPEG, PNG and WebP images. Each file can be up to 12 MB, with up to 50 MB per pack. Review suggested values against the originals, particularly on scans and complex spreadsheets.",
  ],
  [
    "What gets checked?",
    "Payment Ready checks the valuation against the original contract and approved variations, deducts retention and previous net certificates, and compares the result with your claim. It also checks the evidence you list, dates and references. You confirm signatures and the accuracy of the file contents.",
  ],
  [
    "Where are my documents stored?",
    "The pilot saves files and project data in this browser on this device. Anyone using the same browser profile can access them. Use a private device and keep your originals. Clearing browser data or closing a private browsing session can erase your work.",
  ],
  [
    "Does it submit the application for me?",
    "You review the checks and approve the pack yourself. Download the ZIP, then send it by email or upload it to your client’s portal. Payment Ready is a checking aid. It cannot guarantee acceptance, payment or legal compliance.",
  ],
];

function Flag() {
  return (
    <svg width="22" height="15" viewBox="0 0 60 40" aria-hidden="true">
      <clipPath id="flag">
        <rect width="60" height="40" rx="4" />
      </clipPath>
      <g clipPath="url(#flag)">
        <path fill="#143683" d="M0 0h60v40H0z" />
        <path d="M0 0l60 40m0-40L0 40" stroke="#fff" strokeWidth="8" />
        <path d="M0 0l60 40m0-40L0 40" stroke="#d12339" strokeWidth="3" />
        <path d="M30 0v40M0 20h60" stroke="white" strokeWidth="14" />
        <path d="M30 0v40M0 20h60" stroke="#d12339" strokeWidth="8" />
      </g>
    </svg>
  );
}

function ReadinessPreview() {
  return (
    <figure
      className="readiness-preview"
      aria-label="Example showing eight out of ten checks passed"
    >
      <figcaption>
        <div className="score-gauge">
          <b>
            8<span>/10</span>
          </b>
        </div>
        <div>
          <h2>Readiness report</h2>
          <p>8 of 10 checks passed</p>
        </div>
      </figcaption>
      <ul>
        {[
          "Contract value verified",
          "Variations approved",
          "Timesheets attached",
        ].map((label) => (
          <li key={label}>
            <CircleCheck />
            {label}
          </li>
        ))}
        <li>
          <CircleAlert />
          Signed delivery note<span>Missing</span>
        </li>
      </ul>
    </figure>
  );
}

export default function LandingPage() {
  return (
    <div className="landing">
      <header className="home-header">
        <div className="home-wrap">
          <Brand />
          <nav aria-label="Main" className="home-nav">
            <a href="#product">Product</a>
            <a href="#how-it-works">How it works</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQs</a>
          </nav>
          <div className="home-actions">
            <a
              className="book"
              href={WALKTHROUGH_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Book a walkthrough
            </a>
            <a className="home-btn small" href="/app/">
              Open workspace
            </a>
            <MobileMenu />
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <img
            alt=""
            src="/site.webp"
            fetchPriority="high"
            className="hero-picture"
          />
          <div className="home-wrap hero-grid">
            <div className="hero-content">
              <div className="trade-badge">
                <Flag />
                Built for UK subcontractors
              </div>
              <h1>
                Get your payment
                <br />
                application right
                <br />
                <span>first time.</span>
              </h1>
              <p>
                Check your figures, catch missing evidence and build a complete
                payment pack before you submit.
              </p>
              <div className="hero-buttons">
                <a className="home-btn" href="/app/#new">
                  Start a payment pack
                </a>
                <a className="home-btn outline" href="/sample/">
                  <FileText size={19} />
                  View sample report
                </a>
              </div>
              <div className="pilot-note">
                <ShieldCheck size={17} />
                Free to try
                <span aria-hidden />
                No card required
              </div>
            </div>
            <ReadinessPreview />
          </div>
        </section>
        <section
          id="product"
          className="home-wrap benefits"
          aria-label="What Payment Ready checks"
        >
          {benefits.map(({ icon: Icon, title, detail }) => (
            <article key={title}>
              <div>
                <Icon size={25} strokeWidth={1.85} />
              </div>
              <section>
                <h2>{title}</h2>
                <p>{detail}</p>
              </section>
            </article>
          ))}
        </section>
        <section className="home-section tour" id="how-it-works">
          <div className="home-wrap">
            <Walkthrough />
          </div>
        </section>
        <section className="home-section home-wrap pricing" id="pricing">
          <h2>Pilot pricing</h2>
          <p>
            Try the workspace for free. These are proposed monthly plans for the
            full service. No subscription starts today.
          </p>
          <div>
            {plans.map(([name, price, projects, packs]) => (
              <article key={name}>
                <h3>{name}</h3>
                <p>
                  <strong>£{price}</strong> / month
                </p>
                <span>
                  <Check />
                  {projects}
                </span>
                <span>
                  <Check />
                  {packs}
                </span>
              </article>
            ))}
          </div>
          <a
            className="home-btn"
            href={WALKTHROUGH_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Book a walkthrough
          </a>
        </section>
        <section className="home-section faq" id="faq">
          <div className="home-wrap">
            <h2>Frequently asked questions</h2>
            <div>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>
                    {question}
                    <ChevronDown size={20} />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="home-wrap">
        <Brand />
        <p>
          Payment Ready helps check applications. It does not guarantee payment
          or provide legal advice.
        </p>
      </footer>
    </div>
  );
}
