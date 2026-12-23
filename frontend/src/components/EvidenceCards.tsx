import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Calendar, Globe } from "lucide-react";
import { SignalItem, SourceItem } from "../api/client";
import { ScoreIndicator } from "./ScoreIndicator";

export function SourceCard({ source }: { source: SourceItem }) {
  return (
    <div className="rounded-2xl border border-[#E9EAF2] bg-white p-4 shadow-sm transition-colors hover:border-[#6554E8]/30">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#17172A] hover:text-[#6554E8]"
          >
            <span className="truncate">{source.title}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#6554E8]" />
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#777B91]">
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3 w-3" />
              {source.publisher}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              Published:{" "}
              {source.published_at
                ? new Date(source.published_at).toLocaleDateString()
                : "Date unavailable"}
            </span>
            <span>Collected: {new Date(source.retrieved_at).toLocaleDateString()}</span>
          </div>
        </div>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-[#777B91]">{source.snippet}</p>
    </div>
  );
}

export function SignalCard({ signal }: { signal: SignalItem }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-[#E9EAF2] bg-white p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#F0EEFF] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#6554E8]">
              {signal.signal_type.replace(/_/g, " ")}
            </span>
            {signal.source_publisher && (
              <span className="text-xs text-[#777B91]">Source: {signal.source_publisher}</span>
            )}
          </div>
          <p className="text-sm font-semibold text-[#17172A]">{signal.description}</p>
          {signal.business_implication && (
            <p className="text-xs text-[#777B91]">
              <span className="font-medium text-[#17172A]">Opportunity angle:</span>{" "}
              {signal.business_implication}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <ScoreIndicator score={signal.total_score} />
          <button
            type="button"
            onClick={() => setExpanded((p) => !p)}
            className="rounded-xl border border-[#E9EAF2] p-2 text-[#777B91] hover:bg-[#F7F8FC] hover:text-[#17172A]"
            aria-label="Toggle signal score breakdown"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-xl bg-[#F7F8FC] px-3 py-2">
          <span className="text-[#777B91]">Relevance:</span>{" "}
          <span className="font-semibold text-[#17172A]">{signal.relevance_score}/40</span>
        </div>
        <div className="rounded-xl bg-[#F7F8FC] px-3 py-2">
          <span className="text-[#777B91]">Freshness:</span>{" "}
          <span className="font-semibold text-[#17172A]">{signal.freshness_score}/25</span>
        </div>
        <div className="rounded-xl bg-[#F7F8FC] px-3 py-2">
          <span className="text-[#777B91]">Credibility:</span>{" "}
          <span className="font-semibold text-[#17172A]">{signal.credibility_score}/20</span>
        </div>
        <div className="rounded-xl bg-[#F7F8FC] px-3 py-2">
          <span className="text-[#777B91]">Specificity:</span>{" "}
          <span className="font-semibold text-[#17172A]">{signal.specificity_score}/15</span>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 border-t border-[#E9EAF2] pt-4 space-y-3 text-xs">
          <div>
            <div className="font-semibold text-[#17172A] mb-1">Supporting Evidence Excerpt</div>
            <blockquote className="rounded-xl border-l-4 border-[#6554E8] bg-[#F7F8FC] p-3 text-[#777B91] italic">
              "{signal.evidence}"
            </blockquote>
          </div>
          {signal.source_url && (
            <div>
              <a
                href={signal.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#3C72E8] hover:underline"
              >
                {signal.source_title || signal.source_url}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
          {signal.score_explanation && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#777B91]">
              {Object.entries(signal.score_explanation).map(([key, val]) =>
                val?.reason ? (
                  <div key={key} className="rounded-xl bg-[#F7F8FC] p-2.5">
                    <span className="font-semibold capitalize text-[#17172A]">{key}:</span>{" "}
                    {val.reason}
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
