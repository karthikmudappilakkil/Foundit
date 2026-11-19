import React from "react";
import { Check } from "lucide-react";

export interface StepperProps {
  currentStep: number;
  totalSteps?: number;
  stepLabels?: string[];
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  currentStep,
  totalSteps = 3,
  stepLabels,
  className = "",
}) => {
  const steps = Array.from({ length: totalSteps }, (_, i) => i + 1);

  return (
    <nav aria-label="Progress" className={`w-full py-1.5 ${className}`}>
      <ol className="flex items-center justify-center w-full max-w-xs mx-auto">
        {steps.map((step, index) => {
          const isCompleted = step < currentStep;
          const isCurrent = step === currentStep;

          return (
            <React.Fragment key={step}>
              <li className="relative flex flex-col items-center">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    isCurrent
                      ? "bg-[#1A1A1A] text-white ring-2 ring-zinc-300"
                      : isCompleted
                      ? "bg-zinc-800 text-white"
                      : "bg-white text-zinc-400 border border-zinc-200"
                  }`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <span>{step}</span>
                  )}
                </div>

                {stepLabels && stepLabels[index] && (
                  <span
                    className={`text-xs mt-1.5 tracking-tight ${
                      isCurrent
                        ? "text-zinc-900 font-bold"
                        : isCompleted
                        ? "text-zinc-700 font-semibold"
                        : "text-zinc-400 font-medium"
                    }`}
                  >
                    {stepLabels[index]}
                  </span>
                )}
              </li>

              {index < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 rounded transition-colors ${
                    step < currentStep ? "bg-zinc-800" : "bg-zinc-200"
                  }`}
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
};
