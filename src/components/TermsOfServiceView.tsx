import React from 'react';
import { Clock, FileText, Headphones } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import { TRANSLATIONS } from '../i18n/translations';
import { BackReturnButton } from './BackReturnButton';
import { STORE_POLICY_CONTENT } from './PostLoginTermsModal';

interface TermsOfServiceViewProps {
  language: AppLanguage;
  onBack: () => void;
}

export const TermsOfServiceView: React.FC<TermsOfServiceViewProps> = ({
  language,
  onBack,
}) => {
  const t = TRANSLATIONS[language];
  const content = STORE_POLICY_CONTENT[language];

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-sky-700">{t.termsKicker}</p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-sky-950 tracking-tight">
              {content.title}
            </h1>
          </div>
        </div>

        <BackReturnButton onClick={onBack} label={t.backBtn} />
      </div>

      <div className="bg-white border border-sky-100 rounded-3xl p-5 sm:p-7 shadow-xs space-y-4">
        {content.clauses.map((clause, index) => (
          <div
            key={clause.number}
            className="p-4 rounded-2xl bg-[#F8FCFF] border border-sky-100 space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg text-xs font-extrabold bg-sky-100 text-sky-800 shrink-0">
                {clause.number}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                {clause.heading}
              </h2>
            </div>
            <p
              className={`text-sm leading-relaxed ${
                index === 1 ? 'text-rose-800 font-medium' : 'text-slate-600'
              }`}
            >
              {clause.body}
            </p>
          </div>
        ))}

        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-sky-950">
              {content.supportHeading}
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {content.supportBody}
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 bg-white border border-sky-200 px-3 py-1.5 rounded-xl">
              <Clock className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{content.supportHours}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
