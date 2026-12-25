import { ConcordanceView, FrequencyView, PosView } from "@/components/lab/result-view";
import type { AnalysisDetails } from "@/lib/types";

/** Сохранённый результат: его видит автор, а после сдачи задания и преподаватель. */
export function AnalysisView({ analysis }: { analysis: AnalysisDetails }) {
  if (analysis.type === "frequency") return <FrequencyView result={analysis.result} by={analysis.params?.by ?? "form"} />;
  if (analysis.type === "concordance") return <ConcordanceView result={analysis.result} />;
  return <PosView result={analysis.result} />;
}
