import React, { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Check, Compass, Layers3, PenLine, Sparkles, X } from "lucide-react";

type Intent = "learn" | "write" | "plan" | "build";

interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: (intent: Intent) => void;
  onSkip: () => void;
}

const INTENTS: Array<{ id: Intent; label: string; description: string; icon: React.ReactNode }> = [
  { id: "learn", label: "Learn and research", description: "Collect ideas, references, and connected notes.", icon: <BookOpen size={18} /> },
  { id: "write", label: "Write and journal", description: "Turn thoughts into calm, well-structured pages.", icon: <PenLine size={18} /> },
  { id: "plan", label: "Plan a project", description: "Break work into notes, tasks, and useful views.", icon: <Layers3 size={18} /> },
  { id: "build", label: "Build a knowledge system", description: "Design a personal wiki that grows with you.", icon: <Compass size={18} /> },
];

const STEPS = [
  { eyebrow: "WELCOME", title: "A quieter place for connected thinking.", body: "Zine keeps your notes local, readable, and yours. Let’s make the first few minutes useful.", icon: <Sparkles size={30} /> },
  { eyebrow: "YOUR STARTING POINT", title: "What are you doing today?", body: "Choose a starting point. You can change direction whenever you want.", icon: <Compass size={30} /> },
  { eyebrow: "A SMALL TOUR", title: "Write, connect, and publish.", body: "Write in Markdown, switch to Read or Split view, draw on a canvas, and export a clean page when you are ready.", icon: <Layers3 size={30} /> },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onComplete, onSkip }) => {
  const [step, setStep] = useState(0);
  const [intent, setIntent] = useState<Intent | null>(null);
  const current = STEPS[step];
  const canContinue = step !== 1 || Boolean(intent);
  const progressLabel = useMemo(() => `${step + 1} / ${STEPS.length}`, [step]);

  if (!isOpen) return null;

  const finish = () => onComplete(intent ?? "learn");

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-md" />
      <section className="relative w-full max-w-3xl overflow-hidden rounded-[2rem] border border-line bg-paper shadow-2xl">
        <button type="button" onClick={onSkip} aria-label="Close tutorial" className="absolute right-5 top-5 rounded-full p-2 text-muted transition hover:bg-bg hover:text-ink">
          <X size={18} />
        </button>

        <div className="grid md:grid-cols-[0.9fr_1.1fr]">
          <div className="relative min-h-[310px] overflow-hidden bg-ink p-8 text-bg md:min-h-[460px]">
            <div className="absolute inset-0 opacity-30" aria-hidden="true">
              <div className="absolute left-8 top-12 h-36 w-36 rounded-full border border-bg/50" />
              <div className="absolute bottom-10 right-8 h-44 w-44 rotate-12 border border-bg/40" />
              <div className="absolute inset-x-0 top-1/2 border-t border-bg/20" />
              <div className="absolute bottom-0 left-1/2 h-full border-l border-bg/20" />
            </div>
            <div className="relative flex h-full flex-col justify-between">
              <div>
                <div className="mb-10 flex items-center gap-3 text-[10px] font-bold tracking-[0.3em] text-bg/60"><span className="h-2 w-2 rounded-full bg-accent" /> ZINE / FIRST RUN</div>
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-bg">{current.icon}</div>
                <p className="mb-3 text-[10px] font-bold tracking-[0.3em] text-bg/50">{current.eyebrow}</p>
                <h2 className="max-w-sm font-serif text-4xl leading-tight">{current.title}</h2>
              </div>
              <div className="mt-10 flex items-center justify-between text-[10px] font-mono tracking-widest text-bg/50"><span>{progressLabel}</span><span>LOCAL / PRIVATE</span></div>
            </div>
          </div>

          <div className="p-8 md:p-12">
            <div className="mb-8 flex items-center justify-between"><span className="text-xs text-muted">Set up your workspace</span><span className="h-1.5 w-28 rounded-full bg-bg"><span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></span></div>
            <p className="mb-8 text-base leading-relaxed text-muted">{current.body}</p>

            {step === 1 && (
              <div className="space-y-3">
                {INTENTS.map((option) => (
                  <button key={option.id} type="button" onClick={() => setIntent(option.id)} className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${intent === option.id ? "border-accent bg-accent/10" : "border-line bg-bg hover:border-accent/50"}`}>
                    <span className={`mt-0.5 rounded-lg p-2 ${intent === option.id ? "bg-accent text-bg" : "bg-paper text-accent"}`}>{option.icon}</span>
                    <span className="flex-1"><span className="block text-sm font-bold text-ink">{option.label}</span><span className="mt-1 block text-xs leading-relaxed text-muted">{option.description}</span></span>
                    {intent === option.id && <Check className="mt-1 text-accent" size={18} />}
                  </button>
                ))}
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-3 gap-3">
                {["Write", "Connect", "Export"].map((label, index) => <div key={label} className="rounded-2xl border border-line bg-bg p-4"><div className="mb-8 h-1.5 w-1/2 rounded-full bg-accent/60" /><div className="mb-2 h-2 w-full rounded-full bg-line" /><div className="h-2 w-3/4 rounded-full bg-line" /><p className="mt-6 text-[10px] font-bold uppercase tracking-widest text-muted">0{index + 1} / {label}</p></div>)}
              </div>
            )}

            <div className="mt-10 flex items-center justify-between gap-3"><button type="button" onClick={onSkip} className="text-xs font-bold uppercase tracking-widest text-muted hover:text-ink">Skip for now</button><div className="flex gap-2">{step > 0 && <button type="button" onClick={() => setStep((value) => value - 1)} className="rounded-xl border border-line px-5 py-3 text-xs font-bold uppercase tracking-widest text-muted hover:text-ink">Back</button>}<button type="button" disabled={!canContinue} onClick={() => step === STEPS.length - 1 ? finish() : setStep((value) => value + 1)} className="primary-button flex items-center gap-2 px-5 py-3 text-xs disabled:cursor-not-allowed disabled:opacity-50">{step === STEPS.length - 1 ? "Start using Zine" : "Continue"}{step === STEPS.length - 1 ? <Check size={15} /> : <ArrowRight size={15} />}</button></div></div>
          </div>
        </div>
      </section>
    </div>
  );
};
