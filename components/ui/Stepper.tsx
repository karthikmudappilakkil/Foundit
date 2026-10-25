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
    <nav aria-label="Progress" className={`w-full py-2 ${className}`}>
      <ol className="flex items-center justify-center w-full max-w-xs mx-auto">
        {steps.map((step, index) => {
          const isCompleted = step < currentStep;
          const isCurrent = step === currentStep;

          return (
            <React.Fragment key={step}>
              <li className="relative flex flex-col items-center">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-all ${
                    isCurrent
                      ? "bg-foundit-blue text-white shadow-sm ring-4 ring-blue-50"
                      : isCompleted
                      ? "bg-foundit-blue text-white"
                      : "bg-slate-100 text-slate-400 border border-slate-200"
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
                    className={`text-[10px] mt-1 tracking-tight font-medium ${
                      isCurrent
                        ? "text-foundit-blue font-semibold"
                        : isCompleted
                        ? "text-slate-700"
                        : "text-slate-400"
                    }`}
                  >
                    {stepLabels[index]}
                  </span>
                )}
              </li>

              {index < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 rounded transition-colors ${
                    step < currentStep ? "bg-foundit-blue" : "bg-slate-200"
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
