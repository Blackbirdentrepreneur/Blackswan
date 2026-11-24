import { clauseLink, LEVEL_TEXT, levelsOf, type Level } from "../policy/analyze";
import type { PolicyCategory, PolicyFlag, SiteVerdict } from "../shared/types";
import { formatDate } from "./components";

const LEVEL_TONE: Record<Level, string> = {
  trains_ai: "rust",
  shares_ai: "rust",
  ai_features: "amber",
  mentions_ai: "",
  none: "olive",
  unknown: "",
};

const FLAG_TITLE: Record<PolicyCategory, string> = {
  trains_ai: "Says it may train AI on your content",
  shares_ai: "Says it may share with AI companies",
  ai_features: "Uses AI features",
  opt_out: "Offers an AI opt-out",
  mentions_ai: "Mentions AI",
};

const PROBLEM_TEXT: Record<NonNullable<SiteVerdict["problem"]>, string> = {
  no_policy_found: "Shield couldn't find a privacy policy or terms link on this site.",
  not_english: "This site's policy isn't in English. Shield v1 only checks English policies, so it's not checked.",
  js_only: "This site's policy only appears after the page runs its scripts, so Shield couldn't read it in the background.",
  fetch_failed: "Shield couldn't open this site's policy pages in the background.",
};

export function LevelPills({ verdict }: { verdict?: SiteVerdict }) {
  return (
    <div className="row wrap" style={{ gap: 6 }}>
      {levelsOf(verdict).map((l) => (
        <span key={l} className={`pill ${LEVEL_TONE[l]}`}>
          {LEVEL_TEXT[l]}
        </span>
      ))}
    </div>
  );
}

function Flag({ f }: { f: PolicyFlag }) {
  return (
    <li style={{ display: "block" }}>
      <div className="row between">
        <strong style={{ fontSize: 13 }}>{FLAG_TITLE[f.category]}</strong>
        {f.isNew && <span className="pill amber">New</span>}
      </div>
      <blockquote className="clause">“{f.quote}”</blockquote>
      <div className="row wrap small" style={{ marginTop: 6, gap: 14 }}>
        <a href={clauseLink(f.url, f.quote)} target="_blank" rel="noreferrer">
          Show in policy
        </a>
        {f.link && (
          <a href={f.link} target="_blank" rel="noreferrer">
            Opt-out setting
          </a>
        )}
      </div>
    </li>
  );
}

export function VerdictDetails({ verdict, onRescan }: { verdict?: SiteVerdict; onRescan?: () => void }) {
  if (!verdict) return <p className="empty">Shield hasn't checked this site's policy yet.</p>;
  // Order flags most serious first; a flag is only ever shown with its clause.
  const order: PolicyCategory[] = ["trains_ai", "shares_ai", "ai_features", "opt_out", "mentions_ai"];
  const flags = verdict.flags.filter((f) => f.quote?.trim()).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row between wrap small">
        <span className={`pill ${verdict.reviewed ? "dark" : ""}`}>{verdict.reviewed ? "Reviewed by Sanity" : "Auto-checked, not reviewed"}</span>
        <span className="muted">
          {verdict.reviewed && verdict.changedAt ? `Policy changed ${formatDate(verdict.changedAt)} · ` : ""}
          Checked {formatDate(verdict.checkedAt)}
        </span>
      </div>
      {verdict.problem && <p className="small">{PROBLEM_TEXT[verdict.problem]}</p>}
      {(verdict.problem === "js_only" || verdict.problem === "fetch_failed") && verdict.policies.length > 0 && (
        <a className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} href={verdict.policies[0].url} target="_blank" rel="noreferrer">
          Open the policy so Shield can read it
        </a>
      )}
      {!verdict.problem && !flags.length && (
        <p className="small">
          No mention of AI found in {verdict.policies.length === 1 ? "this policy" : "these policies"}. That isn't a guarantee: a policy is
          what a company says, and silence doesn't mean it won't use AI.
        </p>
      )}
      {flags.length > 0 && (
        <ul className="list">
          {flags.map((f, i) => (
            <Flag key={i} f={f} />
          ))}
        </ul>
      )}
      {verdict.optOutUrl && !flags.some((f) => f.link === verdict.optOutUrl) && (
        <a className="small" href={verdict.optOutUrl} target="_blank" rel="noreferrer">
          Open this site's AI opt-out setting
        </a>
      )}
      {verdict.policies.length > 0 && (
        <div className="small muted">
          Read:{" "}
          {verdict.policies.map((p, i) => (
            <span key={p.url}>
              {i > 0 && " · "}
              <a href={p.url} target="_blank" rel="noreferrer">
                {p.kind === "privacy" ? "Privacy policy" : p.kind === "terms" ? "Terms" : "Policy"}
              </a>
            </span>
          ))}
        </div>
      )}
      <div className="row between">
        <span className="notice-legal">Shield reports what a policy says. It isn't legal advice, and Shield never calls a site “safe”.</span>
        {!verdict.reviewed && onRescan && (
          <button className="btn btn-link small" onClick={onRescan}>
            Check again
          </button>
        )}
      </div>
    </div>
  );
}
